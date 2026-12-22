# Realtime regression tests

Uses a disposable PostgreSQL cluster at `127.0.0.1:55441`, local trust authentication,
and the `realtime_test` superuser. The fixture creates and removes its own uniquely
named database and never reads application configuration or runs production migrations.

If port 55441 is reserved/unavailable, set `PULSE_TEST_POSTGRES_PORT` to another local
port and start the disposable cluster on that same port. This override is also supported
by the AI assistant test fixture; it never changes application connection settings.

```powershell
initdb -D <temporary-data-directory> -U realtime_test -A trust --encoding=UTF8 --locale=C
pg_ctl -D <temporary-data-directory> -l <temporary-log-file> -o "-p 55441 -h 127.0.0.1" -w start
dotnet test tests/PulseApi.Realtime.Tests/PulseApi.Realtime.Tests.csproj
pg_ctl -D <temporary-data-directory> -m fast -w stop
```
