# FloraGuard Deployment Guide

## Production Deployment Requirements

---

## System Requirements

### Backend Server
- **OS**: Ubuntu 22.04 LTS or Windows Server 2022
- **Python**: 3.11.x or 3.12.x (NOT 3.15+, TensorFlow incompatible)
- **RAM**: Minimum 2GB, Recommended 4GB+
- **CPU**: 2+ cores (4+ recommended for ML inference)
- **Storage**: 10GB+ (for model files, uploaded images, database)
- **Network**: Static IP or domain name

### Database
- **SQLite**: Currently implemented and verified
- **PostgreSQL**: Not yet implemented in the current database adapter; do not set `DATABASE_URL` until the PostgreSQL migration/adapter work is complete

### Frontend Hosting
- **Static hosting**: Any CDN (Cloudflare, Netlify, Vercel)
- **Or**: Nginx/Apache serving React build

---

## Deployment Steps

### 1. Backend Deployment

#### A. Server Setup (Ubuntu/Linux)

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Python 3.11
sudo apt install python3.11 python3.11-venv python3.11-dev -y

# Install system dependencies
sudo apt install build-essential libssl-dev libffi-dev git -y

# Create app directory
sudo mkdir -p /opt/floraguard
sudo chown $USER:$USER /opt/floraguard
cd /opt/floraguard

# Clone repository
git clone https://github.com/Klab-TekHer-Cohort2/FloraGuard.git .

# Create virtual environment
python3.11 -m venv venv
source venv/bin/activate

# Install dependencies
pip install --upgrade pip
pip install -r requirements.txt
pip install fastapi uvicorn python-multipart python-dotenv httpx gunicorn
```

#### B. Environment Configuration

Create `/opt/floraguard/backend/.env`:

```env
# AI Configuration
FLORAGUARD_AI_ENABLED=true
FLORAGUARD_PREDICTOR=predictor:predict_image
FLORAGUARD_MODEL_PATH=models/floraguard_v2.keras
FLORAGUARD_UPLOAD_DIR=data/rose/user_submitted

# Server Configuration
FLORAGUARD_HOST=0.0.0.0
FLORAGUARD_PORT=8000
FLORAGUARD_WORKERS=4

# Database: SQLite is the implemented adapter
FLORAGUARD_DATABASE_PATH=/opt/floraguard/backend/data/floraguard.db
FLORAGUARD_UPLOAD_DIR=/opt/floraguard/backend/data/uploads

# Security
SECRET_KEY=generate-a-secure-random-key-here
API_RATE_LIMIT=100  # requests per minute per IP

# Weather API (optional)
WEATHER_API_KEY=your-openweathermap-api-key

# USSD Configuration (when available)
USSD_SHORTCODE=*123*45#
USSD_PROVIDER_URL=https://ussd-gateway.mtn.rw/api
USSD_API_KEY=your-ussd-api-key

# IVR Configuration (when available)
IVR_PHONE_NUMBER=+250788123456
IVR_PROVIDER_URL=https://ivr-gateway.example.com/api
IVR_API_KEY=your-ivr-api-key

# CORS (adjust for your frontend domain)
FLORAGUARD_CORS_ORIGINS=https://floraguard.rw,https://www.floraguard.rw
# HTTPS enforcement only when TLS terminates at the app/reverse proxy
FLORAGUARD_REQUIRE_HTTPS=true

# Logging
LOG_LEVEL=INFO
LOG_FILE=/var/log/floraguard/app.log
```

#### C. Systemd Service (Linux)

Create `/etc/systemd/system/floraguard.service`:

```ini
[Unit]
Description=FloraGuard FastAPI Backend
After=network.target postgresql.service

[Service]
Type=notify
User=floraguard
Group=floraguard
WorkingDirectory=/opt/floraguard
Environment="PATH=/opt/floraguard/venv/bin"
ExecStart=/opt/floraguard/venv/bin/gunicorn \
    backend.app.main:app \
    --bind 0.0.0.0:8000 \
    --workers 4 \
    --worker-class uvicorn.workers.UvicornWorker \
    --timeout 120 \
    --access-logfile /var/log/floraguard/access.log \
    --error-logfile /var/log/floraguard/error.log
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
# Create logs directory
sudo mkdir -p /var/log/floraguard
sudo chown floraguard:floraguard /var/log/floraguard

# Enable service
sudo systemctl enable floraguard
sudo systemctl start floraguard
sudo systemctl status floraguard
```

#### D. Nginx Reverse Proxy

Create `/etc/nginx/sites-available/floraguard`:

```nginx
upstream floraguard_backend {
    server 127.0.0.1:8000;
}

server {
    listen 80;
    server_name api.floraguard.rw;

    # Redirect HTTP to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.floraguard.rw;

    # SSL Configuration (use Let's Encrypt)
    ssl_certificate /etc/letsencrypt/live/api.floraguard.rw/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.floraguard.rw/privkey.pem;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Max upload size (for images)
    client_max_body_size 10M;

    location / {
        proxy_pass http://floraguard_backend;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

}
```

Do not expose the upload directory with a static web-server alias. Report
images must be retrieved through the authenticated
`/api/reports/{id}/image` endpoint.

Enable and reload:

```bash
sudo ln -s /etc/nginx/sites-available/floraguard /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

### 2. Frontend Deployment

#### A. Build Production Assets

```bash
cd /opt/floraguard
npm install
npm run build
```

This creates `dist/` directory with optimized production files.

#### B. Nginx Frontend Configuration

Create `/etc/nginx/sites-available/floraguard-frontend`:

```nginx
server {
    listen 80;
    server_name floraguard.rw www.floraguard.rw;

    # Redirect HTTP to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name floraguard.rw www.floraguard.rw;

    # SSL Configuration
    ssl_certificate /etc/letsencrypt/live/floraguard.rw/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/floraguard.rw/privkey.pem;

    root /opt/floraguard/dist;
    index index.html;

    # PWA Service Worker
    location /sw.js {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        expires 0;
    }

    # Static assets (cache aggressively)
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # SPA fallback - always serve index.html for client-side routing
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

#### C. Or Deploy to CDN (Recommended)

**Netlify:**
```bash
npm run build
netlify deploy --prod --dir=dist
```

**Vercel:**
```bash
vercel --prod
```

**Cloudflare Pages:**
```bash
# Connect GitHub repo in Cloudflare dashboard
# Build command: npm run build
# Output directory: dist
```

---

### 3. Database Setup

The current implementation uses SQLite and initializes/migrates the schema automatically at startup.

```bash
cd /opt/floraguard
source venv/bin/activate
mkdir -p backend/data/uploads
python -c "from backend.app.database import Database; Database('/opt/floraguard/backend/data/floraguard.db').initialize()"
```

Back up the database and upload directory before upgrading application code. PostgreSQL requires a separate adapter and migration implementation before it can be enabled safely.

---

### 4. SSL/TLS Certificates (Let's Encrypt)

```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx -y

# Obtain certificates
sudo certbot --nginx -d api.floraguard.rw
sudo certbot --nginx -d floraguard.rw -d www.floraguard.rw

# Auto-renewal (cron job)
sudo crontab -e
# Add:
0 0 * * * certbot renew --quiet
```

---

### 5. Monitoring & Logging

#### A. Application Logs

```bash
# View logs
sudo journalctl -u floraguard -f

# Or direct log files
tail -f /var/log/floraguard/app.log
tail -f /var/log/floraguard/error.log
```

#### B. System Monitoring

**Install monitoring tools:**
```bash
# Prometheus + Grafana for metrics
sudo apt install prometheus grafana -y

# Or use cloud monitoring:
# - AWS CloudWatch
# - Azure Monitor
# - Google Cloud Monitoring
```

#### C. Error Tracking

**Sentry Integration:**

```bash
pip install sentry-sdk
```

Add to `backend/app/main.py`:
```python
import sentry_sdk
from sentry_sdk.integrations.fastapi import FastApiIntegration

sentry_sdk.init(
    dsn="your-sentry-dsn-here",
    integrations=[FastApiIntegration()],
    traces_sample_rate=0.1,
)
```

---

### 6. Backup Strategy

#### Daily Backups

Create `/opt/floraguard/scripts/backup.sh`:

```bash
#!/bin/bash
BACKUP_DIR="/backups/floraguard"
DATE=$(date +%Y%m%d_%H%M%S)

# Backup database
pg_dump floraguard | gzip > "$BACKUP_DIR/db_$DATE.sql.gz"

# Backup uploaded images
tar -czf "$BACKUP_DIR/uploads_$DATE.tar.gz" /opt/floraguard/backend/uploads

# Backup models
tar -czf "$BACKUP_DIR/models_$DATE.tar.gz" /opt/floraguard/models

# Keep only last 30 days
find $BACKUP_DIR -name "*.gz" -mtime +30 -delete

echo "Backup completed: $DATE"
```

Add to cron:
```bash
sudo crontab -e
# Daily at 2 AM
0 2 * * * /opt/floraguard/scripts/backup.sh >> /var/log/floraguard/backup.log 2>&1
```

---

### 7. Security Hardening

#### A. Firewall (UFW)

```bash
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS
sudo ufw enable
```

#### B. Fail2Ban (Brute Force Protection)

```bash
sudo apt install fail2ban -y
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

#### C. Rate Limiting

Already configured in Nginx. Adjust as needed:

```nginx
limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;

server {
    # ...
    location /api/ {
        limit_req zone=api burst=20 nodelay;
        # ...
    }
}
```

---

### 8. Performance Optimization

#### A. Redis Caching (Optional)

```bash
sudo apt install redis-server -y

# Install Python client
pip install redis

# Configure in backend
REDIS_URL=redis://localhost:6379/0
```

#### B. Model Optimization

```python
# Use TensorFlow Lite for faster inference
import tensorflow as tf

converter = tf.lite.TFLiteConverter.from_keras_model(model)
converter.optimizations = [tf.lite.Optimize.DEFAULT]
tflite_model = converter.convert()
```

#### C. CDN for Static Assets

- Use Cloudflare, AWS CloudFront, or Azure CDN
- Serve images and frontend assets from CDN
- Reduces server load and improves global performance

---

### 9. Scaling Strategy

#### Horizontal Scaling

**Load Balancer (Nginx):**

```nginx
upstream floraguard_cluster {
    least_conn;
    server 10.0.0.1:8000;
    server 10.0.0.2:8000;
    server 10.0.0.3:8000;
}
```

**Docker + Kubernetes:**

```dockerfile
# Dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
CMD ["gunicorn", "backend.app.main:app", "--bind", "0.0.0.0:8000", "--workers", "4", "--worker-class", "uvicorn.workers.UvicornWorker"]
```

```yaml
# kubernetes/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: floraguard-backend
spec:
  replicas: 3
  selector:
    matchLabels:
      app: floraguard
  template:
    metadata:
      labels:
        app: floraguard
    spec:
      containers:
      - name: backend
        image: floraguard:latest
        ports:
        - containerPort: 8000
        resources:
          requests:
            memory: "2Gi"
            cpu: "1"
          limits:
            memory: "4Gi"
            cpu: "2"
```

---

### 10. USSD/IVR Integration

#### MTN Rwanda USSD Integration

```python
# backend/app/integrations/mtn_ussd.py
import httpx

async def send_ussd_menu(session_id: str, phone: str, text: str):
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://ussd-gateway.mtn.rw/api/v1/send",
            json={
                "session_id": session_id,
                "phone_number": phone,
                "text": text,
            },
            headers={
                "Authorization": f"Bearer {settings.mtn_ussd_api_key}"
            }
        )
        return response.json()
```

#### Airtel Rwanda IVR Integration

```python
# backend/app/integrations/airtel_ivr.py
import httpx

async def initiate_ivr_call(phone: str, language: str = "kin"):
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://ivr-gateway.airtel.rw/api/v1/call",
            json={
                "destination": phone,
                "language": language,
                "flow_id": "floraguard_diagnosis"
            },
            headers={
                "Authorization": f"Bearer {settings.airtel_ivr_api_key}"
            }
        )
        return response.json()
```

---

## Cloud Deployment Options

### AWS

**Services:**
- EC2: Backend server
- RDS PostgreSQL: Database
- S3: Uploaded images storage
- CloudFront: CDN for frontend
- Lambda: Serverless AI inference (optional)

**Estimated Cost:** $50-150/month (for 1,000-10,000 users)

### Azure

**Services:**
- App Service: Backend
- Azure Database for PostgreSQL
- Blob Storage: Images
- Azure CDN: Frontend
- Cognitive Services: Alternative to self-hosted AI

**Estimated Cost:** $60-180/month

### Heroku (Easiest for MVP)

```bash
# Install Heroku CLI
heroku create floraguard-api

# Add buildpacks
heroku buildpacks:add heroku/python

# Set environment variables
heroku config:set FLORAGUARD_AI_ENABLED=true
heroku config:set DATABASE_URL=postgres://...

# Deploy
git push heroku main

# Scale workers
heroku ps:scale web=2
```

**Cost:** $25-50/month (Hobby/Professional tier)

---

## Post-Deployment Checklist

- [ ] SSL certificates installed and auto-renewal configured
- [ ] Database backups running daily
- [ ] Monitoring and alerting configured
- [ ] Error tracking (Sentry) integrated
- [ ] Rate limiting enabled
- [ ] Firewall rules configured
- [ ] Environment variables secured
- [ ] CORS origins properly set
- [ ] Log rotation configured
- [ ] Health check endpoint working (`/health`)
- [ ] API documentation accessible (`/docs`)
- [ ] Model files uploaded and accessible
- [ ] Test image upload and diagnosis
- [ ] Test USSD/IVR flows (when integrated)

---

## Maintenance

### Weekly:
- Review error logs
- Check disk usage
- Monitor API response times

### Monthly:
- Update dependencies (`pip list --outdated`)
- Review and analyze usage metrics
- Retrain model with new farmer photos

### Quarterly:
- Security audit
- Performance optimization review
- User feedback analysis

---

## Support Contacts

**Technical Issues:**
- Email: dev@floraguard.rw
- GitHub: https://github.com/Klab-TekHer-Cohort2/FloraGuard/issues

**Partnerships:**
- Email: partnerships@floraguard.rw

**Farmers Support:**
- Phone: +250 788 XXX XXX
- WhatsApp: +250 788 XXX XXX

---

**Document Version:** 1.0  
**Last Updated:** December 10, 2026  
**Maintained By:** FloraGuard Development Team
