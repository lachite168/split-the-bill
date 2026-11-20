use anyhow::{Context, bail, ensure};
use sqlx::{
    Any, AnyPool, ConnectOptions, Transaction,
    any::{AnyPoolOptions, install_default_drivers},
    migrate::Migrator,
    mysql::MySqlConnectOptions,
};
use url::Url;

static SQLITE_MIGRATIONS: Migrator = sqlx::migrate!("./migrations");
static MARIADB_MIGRATIONS: Migrator = sqlx::migrate!("./migrations-mariadb");

#[derive(Clone)]
pub struct Database {
    pool: AnyPool,
    sqlite: bool,
}

impl Database {
    pub async fn from_env() -> anyhow::Result<Self> {
        let url = match std::env::var("WALICAN_DATABASE") {
            Ok(mode) if mode == "neoshowcase" => neoshowcase_url()?,
            Ok(other) => bail!("Unknown WALICAN_DATABASE value: {other}"),
            Err(std::env::VarError::NotPresent) => {
                std::env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite://app.db".into())
            }
            Err(error) => return Err(error).context("Invalid WALICAN_DATABASE"),
        };
        Self::connect(&url).await
    }

    pub async fn connect(url: &str) -> anyhow::Result<Self> {
        install_default_drivers();
        let sqlite = url.starts_with("sqlite:");
        ensure!(
            sqlite || url.starts_with("mysql:"),
            "Use a SQLite or MySQL DATABASE_URL"
        );
        let mut resolved = Url::parse(url).context("Invalid database URL")?;
        let memory = sqlite
            && (url.contains(":memory:")
                || resolved
                    .query_pairs()
                    .any(|(key, value)| key == "mode" && value == "memory"));
        if sqlite && !memory && !resolved.query_pairs().any(|(key, _)| key == "mode") {
            resolved.query_pairs_mut().append_pair("mode", "rwc");
        }
        let pool = AnyPoolOptions::new()
            .max_connections(if memory { 1 } else { 5 })
            .after_connect(move |conn, _| {
                Box::pin(async move {
                    if sqlite {
                        sqlx::query("PRAGMA busy_timeout = 5000")
                            .execute(&mut *conn)
                            .await?;
                        sqlx::query("PRAGMA foreign_keys = ON")
                            .execute(&mut *conn)
                            .await?;
                        if !memory {
                            sqlx::query("PRAGMA journal_mode = WAL")
                                .execute(&mut *conn)
                                .await?;
                        }
                    }
                    Ok(())
                })
            })
            .connect(resolved.as_str())
            .await?;
        let migrations = if sqlite {
            &SQLITE_MIGRATIONS
        } else {
            &MARIADB_MIGRATIONS
        };
        migrations.run(&pool).await?;
        Ok(Self { pool, sqlite })
    }

    pub fn pool(&self) -> &AnyPool {
        &self.pool
    }

    pub(crate) async fn begin_write(&self) -> Result<Transaction<'static, Any>, sqlx::Error> {
        if self.sqlite {
            self.pool.begin_with("BEGIN IMMEDIATE").await
        } else {
            self.pool.begin().await
        }
    }

    pub(crate) fn lock_rows(&self) -> bool {
        !self.sqlite
    }
}

fn neoshowcase_url() -> anyhow::Result<String> {
    fn required(name: &str) -> anyhow::Result<String> {
        let value =
            std::env::var(name).with_context(|| format!("NeoShowcase MariaDB requires {name}"))?;
        ensure!(!value.is_empty(), "NeoShowcase MariaDB requires {name}");
        Ok(value)
    }
    let port = required("NS_MARIADB_PORT")?
        .parse()
        .context("Invalid NS_MARIADB_PORT")?;
    Ok(MySqlConnectOptions::new()
        .host(&required("NS_MARIADB_HOSTNAME")?)
        .port(port)
        .username(&required("NS_MARIADB_USER")?)
        .password(&required("NS_MARIADB_PASSWORD")?)
        .database(&required("NS_MARIADB_DATABASE")?)
        .to_url_lossy()
        .into())
}
