# Worker downtime regression tests

These tests use real PostgreSQL and ASP.NET Core TestServer with signed JWTs.
They never load application configuration or execute migrations.

Start a disposable PostgreSQL cluster listening only on `127.0.0.1:55439`,
with a `downtime_test` superuser and local trust authentication. For example,
using the PostgreSQL binaries and a new temporary data directory:

```powershell
initdb -D <temporary-data-directory> -U downtime_test -A trust --encoding=UTF8 --locale=C
pg_ctl -D <temporary-data-directory> -l <temporary-log-file> -o "-p 55439 -h 127.0.0.1" -w start
dotnet test tests/PulseApi.Downtime.Tests/PulseApi.Downtime.Tests.csproj
pg_ctl -D <temporary-data-directory> -m fast -w stop
```

The fixture creates a uniquely named `downtime_test_*` database using the current
EF model and deletes that database after the run. Long-text tests intentionally
use the updated model rather than the unchanged production migrations.
