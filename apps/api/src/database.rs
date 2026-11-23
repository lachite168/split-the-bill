use std::borrow::Cow;

use anyhow::{Context, bail, ensure};
use sqlx::{
    Any, AnyPool, ConnectOptions, SqlStr, Transaction,
    any::{AnyPoolOptions, install_default_drivers},
    migrate::{MigrateError, Migration, Migrator},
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
                std::env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite://app-traq.db".into())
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
        if sqlite {
            migrate_sqlite(&pool).await?;
        } else {
            MARIADB_MIGRATIONS.run(&pool).await?;
        }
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

async fn migrate_sqlite(pool: &AnyPool) -> Result<(), MigrateError> {
    match SQLITE_MIGRATIONS.run(pool).await {
        Err(MigrateError::VersionMismatch(3)) => {
            let migrations = sqlite_migrations_with_revised_history();
            // This revision of migration 3 already implements migration 4.
            // SQLx validates migration 3 against the exact historical SQL.
            migrations.skip(pool, Some(4)).await?;
            migrations.run(pool).await
        }
        result => result,
    }
}

fn sqlite_migrations_with_revised_history() -> Migrator {
    let migrations = SQLITE_MIGRATIONS
        .iter()
        .map(|migration| {
            if migration.version != 3 {
                return migration.clone();
            }
            Migration::new(
                migration.version,
                migration.description.clone(),
                migration.migration_type,
                SqlStr::from_static(include_str!("revised_user_room_history.sql")),
                migration.no_tx,
            )
        })
        .collect();
    Migrator {
        migrations: Cow::Owned(migrations),
        ..Migrator::DEFAULT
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

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn revised_sqlite_history_survives_upgrade_and_restart() {
        install_default_drivers();
        let pool = AnyPoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .unwrap();
        sqlite_migrations_with_revised_history()
            .run_to(3, &pool)
            .await
            .unwrap();
        sqlx::query(
            "INSERT INTO user_room_history
                (traq_user_id, room_id, last_opened, expires_at, legacy_summary)
             VALUES ('user', 'old-room', 1, 0, 'saved summary')",
        )
        .execute(&pool)
        .await
        .unwrap();

        migrate_sqlite(&pool).await.unwrap();
        migrate_sqlite(&pool).await.unwrap();

        let summary: String = sqlx::query_scalar("SELECT legacy_summary FROM user_room_history")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(summary, "saved summary");
    }
}
