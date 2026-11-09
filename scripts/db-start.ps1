pg_ctl -D "$env:LOCALAPPDATA\Programs\pgsql-data" -l "$env:LOCALAPPDATA\Programs\pgsql-data\server.log" -o "-p 5432 -c listen_addresses=localhost" -w start
