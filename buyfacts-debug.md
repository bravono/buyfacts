BUYFACTS DEBUG CHECKLIST

SITE DOWN
---------
sudo systemctl status nginx
sudo tail -50 /var/log/nginx/error.log

APP ERROR
---------
sudo pm2 list
sudo pm2 logs buyfacts --lines 100

DATABASE ERROR
--------------
sudo pm2 env <id> | grep DATABASE_URL
sudo -u postgres psql -d buyfacts -c "SELECT 1;"
psql "$DATABASE_URL"

DEPLOYMENT
----------
cd /var/www/buyfacts
git pull
npm install
npm run build
sudo pm2 restart ecosystem.config.js --update-env

CONFIG CHECK
------------
cat ecosystem.config.js