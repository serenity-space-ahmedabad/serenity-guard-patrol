#!/bin/bash
P="psql -h /tmp -p 5499 -U postgres -q -v ON_ERROR_STOP=1"
psql -h /tmp -p 5499 -U postgres -q -c "drop database if exists t" -c "create database t" postgres
$P -d t -f /home/claude/pgtest/pre.sql >/dev/null 2>&1 || echo "FAIL pre"
for f in /home/claude/sgp-repo/supabase/migrations/*.sql; do sed -E "s/create extension if not exists (pg_cron|pg_net)[^;]*;//I" $f > /tmp/m.sql; $P -d t -f /tmp/m.sql >/dev/null 2>/tmp/mig.err || { echo "FAIL $f"; head -5 /tmp/mig.err; exit 1; }; done
echo built
