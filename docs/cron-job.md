# Trip instruction cron job

At 4:00 AM America/Chicago the server emails each driver on tomorrow's approved trip. The message is that area's vehicle type instructions, or the default instructions when the area has none.

The app directory on the server is `/home/ubuntu/nodeapps/2026/project4/t1`. Run these commands there as `ubuntu` after the backend has been deployed (so `scripts/send-trip-instructions.mjs` and `.env` are present).

## 1. Confirm the job runs

```bash
cd /home/ubuntu/nodeapps/2026/project4/t1
npm run send-trip-instructions
```

This sends instruction emails for trips that start the next America/Chicago day and prints `Sent N instruction emails.` It does not check the clock, so a manual run sends those emails at whatever time you run it. The cron schedule below is what limits the daily run to 4:00 AM.

## 2. Install the cron job

This writes `/etc/cron.d/vehicle-trip-instructions`. Cron runs the command every day at 4:00 AM America/Chicago as `ubuntu`, and appends output to `logs/trip-instructions.log`.

```bash
sudo mkdir -p /home/ubuntu/nodeapps/2026/project4/t1/logs
sudo chown ubuntu:ubuntu /home/ubuntu/nodeapps/2026/project4/t1/logs
sudo tee /etc/cron.d/vehicle-trip-instructions >/dev/null <<'EOF'
CRON_TZ=America/Chicago
0 4 * * * ubuntu bash -lc 'cd /home/ubuntu/nodeapps/2026/project4/t1 && npm run send-trip-instructions >> /home/ubuntu/nodeapps/2026/project4/t1/logs/trip-instructions.log 2>&1'
EOF
sudo chmod 644 /etc/cron.d/vehicle-trip-instructions
```

## 3. Confirm cron loaded it

```bash
sudo grep vehicle-trip-instructions /var/log/syslog | tail
sudo cat /etc/cron.d/vehicle-trip-instructions
```

The file should show `CRON_TZ=America/Chicago` and `0 4 * * * ubuntu bash -lc ...`.

After 4:00 AM America/Chicago, read the log:

```bash
cat /home/ubuntu/nodeapps/2026/project4/t1/logs/trip-instructions.log
```

## Remove the cron job

```bash
sudo rm /etc/cron.d/vehicle-trip-instructions
```
