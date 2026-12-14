# 🌹 FloraGuard - AI-Powered Rose Disease Detection Platform

[![AI Status](https://img.shields.io/badge/AI-Operational-brightgreen)]()
[![Tests](https://img.shields.io/badge/tests-42%2F42%20passing-brightgreen)]()
[![Model Accuracy](https://img.shields.io/badge/accuracy-87.8%25-blue)]()
[![Python](https://img.shields.io/badge/python-3.11-blue)]()
[![React](https://img.shields.io/badge/react-18.3-blue)]()

**FloraGuard** is an intelligent multi-channel platform that helps Rwandan rose farmers detect and manage crop diseases early using AI-powered image recognition, accessible via smartphone, USSD, and IVR.

---

## 🎯 Quick Start

### Prerequisites
- Python 3.11+ installed (check with `py --list`)
- Node.js 18+ installed
- Git installed

### Run Locally (Development)

```bash
# 1. Clone repository
git clone https://github.com/Klab-TekHer-Cohort2/FloraGuard.git
cd FloraGuard

# 2. Start Backend (with AI)
# Windows:
py -3.11 -m venv venv311
.\venv311\Scripts\Activate.ps1
pip install -r requirements.txt
pip install fastapi uvicorn python-multipart python-dotenv httpx
python -m uvicorn backend.app.main:app --reload --port 8000

# Linux/Mac:
python3.11 -m venv venv311
source venv311/bin/activate
pip install -r requirements.txt
pip install fastapi uvicorn python-multipart python-dotenv httpx
python -m uvicorn backend.app.main:app --reload --port 8000

# 3. Start Frontend (new terminal)
npm install
npm run dev

# 4. Open Browser
# Frontend: http://localhost:5173
# Backend API: http://localhost:8000
# API Docs: http://localhost:8000/docs
```

### Test AI Diagnosis

```bash
# Upload a sample photo
curl -X POST "http://localhost:8000/api/reports" \
  -F "image=@sample_photos/powdery_mildew_1.jpg"

# Expected response:
# {
#   "ai_status": "available",
#   "predicted_problem": "powdery_mildew",
#   "confidence": 0.8843,
#   "severity": "high"
# }
```

---

## 🌟 Features

### ✅ Multi-Channel Access
- **📱 Smartphone PWA**: Progressive Web App with offline support
- **📞 USSD**: Text-based interface for feature phones (`*XXX#`)
- **🎤 IVR**: Voice-based navigation in Kinyarwanda/English/French

### ✅ AI-Powered Diagnosis
- **87.8% accuracy** on 254 test images (93.5% when confident)
- Detects 7 diseases: Black spot, Downy mildew, Powdery mildew, Spider mite, Thrips, Grey mould, plus Healthy
- Real-time image analysis (< 3 seconds)
- Confidence scores and uncertainty flagging

### ✅ Farmer-Friendly Design
- Multilingual support (Kinyarwanda, English, French)
- Works offline (PWA caching)
- Low data usage
- Simple, intuitive interface

### ✅ Smart Features
- Weather-aware risk assessment
- Community disease alerts
- Treatment recommendations
- Historical tracking
- Area-based outbreak monitoring

---

## 📊 AI Model Performance

### Overall Metrics
- **Test Accuracy**: 87.8%
- **Confident Predictions**: 93.5% accuracy
- **Uncertain Rate**: 15% (better than wrong diagnosis)
- **Training Dataset**: 848 images (347 train, 247 validation, 254 test)

### Per-Class Performance

| Disease | Precision | Recall | F1-Score |
|---------|-----------|--------|----------|
| **Grey mould** | 98.0% | 95.9% | 96.9% |
| **Thrips** | 100% | 84.1% | 91.4% |
| **Healthy** | 91.7% | 84.6% | 88.0% |
| Powdery mildew | 87.5% | 92.1% | 89.7% |
| Spider mite | 79.6% | 92.9% | 85.7% |
| Downy mildew | 75.9% | 81.5% | 78.6% |
| Black spot | 77.8% | 75.0% | 76.4% |

### Model Architecture
- **Base**: MobileNetV2 (optimized for mobile devices)
- **Transfer Learning**: Pre-trained on ImageNet
- **Input Size**: 224x224 RGB images
- **Framework**: TensorFlow 2.22
- **Model Size**: ~14 MB (.keras format)

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────┐
│                 User Interfaces                   │
│  📱 Smartphone PWA  │  📞 USSD  │  🎤 IVR        │
└─────────────┬────────────────────────────────────┘
              │
      ┌───────▼──────────┐
      │   FastAPI Backend │
      │   (Python 3.11)   │
      └───────┬───────────┘
              │
    ┌─────────┼─────────┐
    │         │         │
┌───▼───┐ ┌──▼──┐ ┌────▼────┐
│  AI   │ │ DB  │ │ Weather │
│ Model │ │SQLite│ │   API   │
└───────┘ └─────┘ └─────────┘
```

### Tech Stack

**Frontend:**
- React 18.3 + Vite 5.4
- TailwindCSS 3.4
- React Router 6.28
- Axios for API calls
- PWA with service workers
- i18n internationalization

**Backend:**
- FastAPI 0.167 (Python)
- TensorFlow 2.22 (AI inference)
- Uvicorn (ASGI server)
- Pydantic (data validation)
- Python-multipart (file uploads)
- SQLite/PostgreSQL (database)

**AI/ML:**
- TensorFlow/Keras
- MobileNetV2 architecture
- PIL/Pillow (image processing)
- NumPy (numerical operations)

---

## 📁 Project Structure

```
FloraGuard/
├── backend/                    # Python FastAPI backend
│   ├── app/
│   │   ├── main.py            # API routes and FastAPI app
│   │   ├── channels.py        # USSD/IVR handlers
│   │   ├── config.py          # Configuration management
│   │   ├── predictor.py       # AI prediction wrapper
│   │   └── database.py        # Database models
│   ├── tests/                 # 42 tests (all passing)
│   ├── uploads/               # Uploaded farmer photos
│   └── .env                   # Environment configuration
├── models/                    # Trained AI models
│   ├── floraguard_v2.keras    # Active model (87.8% accuracy) ⭐
│   ├── floraguard_v2_metadata.json
│   └── active_model.json      # Points to active model
├── src/                       # React frontend source
│   ├── components/            # 18 React components
│   ├── pages/                 # 12+ pages
│   ├── contexts/              # State management
│   ├── services/              # API service layer
│   └── i18n/                  # Translations (kin/en/fr)
├── data/                      # Dataset structure
│   └── rose/
│       └── user_submitted/    # Farmer-uploaded photos
├── predictor.py               # Core AI prediction logic
├── dataset_tools.py           # Dataset utilities
├── severity.py                # Severity estimation
├── sample_photos/             # Test images
├── venv311/                   # Python 3.11 virtual environment
├── requirements.txt           # Python dependencies
├── package.json               # Node.js dependencies
├── AI_INTEGRATION_SUCCESS.md # Technical documentation
├── PRESENTATION_TALKING_POINTS.md
├── DEPLOYMENT_GUIDE.md
└── README.md                  # This file
```

---

## 🔧 Configuration

### Backend Environment (.env)

```env
# AI Configuration
FLORAGUARD_AI_ENABLED=true
FLORAGUARD_PREDICTOR=predictor:predict_image
FLORAGUARD_UPLOAD_DIR=data/rose/user_submitted

# Server
HOST=0.0.0.0
PORT=8000

# Database
DATABASE_URL=sqlite:///./floraguard.db

# API Keys (optional)
WEATHER_API_KEY=your-api-key
USSD_API_KEY=your-ussd-key
IVR_API_KEY=your-ivr-key
```

### Frontend Configuration (.env)

```env
VITE_API_URL=http://localhost:8000
VITE_ENVIRONMENT=development
```

---

## 📡 API Endpoints

### Core Endpoints

```http
POST   /api/reports              # Submit photo for diagnosis
GET    /api/reports              # List all reports
GET    /api/reports/{id}         # Get specific report
POST   /api/ussd                 # USSD session handler
POST   /api/ivr                  # IVR session handler
GET    /api/alerts               # Active disease alerts
GET    /health                   # Health check
GET    /docs                     # Interactive API documentation
```

### Example: Diagnose Photo

**Request:**
```bash
curl -X POST "http://localhost:8000/api/reports" \
  -F "image=@rose_leaf.jpg" \
  -F "latitude=-1.9441" \
  -F "longitude=30.0619" \
  -F "area=Gishari Flower Park"
```

**Response:**
```json
{
  "id": 1,
  "input_channel": "SMARTPHONE",
  "image_url": "/uploads/abc123.jpg",
  "image_available": true,
  "ai_status": "available",
  "predicted_problem": "powdery_mildew",
  "severity": "high",
  "confidence": 0.8843,
  "area": "Gishari Flower Park",
  "timestamp": "2026-12-10T20:00:00Z",
  "risk_level": "MEDIUM",
  "risk_score": 15,
  "alert_generated": false
}
```

---

## 🧪 Testing

### Run All Tests

```bash
# Activate virtual environment
.\venv311\Scripts\Activate.ps1  # Windows
source venv311/bin/activate     # Linux/Mac

# Run pytest
python -m pytest backend/tests -v

# Expected: 42/42 tests passing ✅
```

### Test Categories
- ✅ API endpoint tests
- ✅ AI prediction tests
- ✅ USSD flow tests
- ✅ IVR flow tests
- ✅ Database operations
- ✅ Image upload validation
- ✅ Error handling

---

## 🌍 Multi-Language Support

### Available Languages
- **Kinyarwanda (kin)**: Primary language
- **English (en)**: Secondary
- **French (fr)**: Tertiary

### Translation Files
```
src/i18n/
├── kin.json    # Kinyarwanda translations
├── en.json     # English translations
└── fr.json     # French translations
```

### Add New Language

1. Create `src/i18n/<lang>.json`
2. Copy structure from `en.json`
3. Translate all keys
4. Update `src/i18n/config.js`

---

## 🚀 Deployment

See **[DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)** for comprehensive deployment instructions including:
- Production server setup
- SSL/TLS configuration
- Database setup (PostgreSQL)
- Nginx reverse proxy
- Systemd service configuration
- Monitoring and logging
- Backup strategies
- Cloud deployment (AWS, Azure, Heroku)

**Quick Deploy to Heroku:**
```bash
heroku create floraguard-api
heroku buildpacks:add heroku/python
git push heroku main
```

---

## 📈 Roadmap

### Phase 1 (Completed) ✅
- [x] AI model training (87.8% accuracy)
- [x] Backend API with FastAPI
- [x] React PWA frontend
- [x] USSD/IVR simulators
- [x] Multi-language support
- [x] Photo upload and diagnosis
- [x] 42/42 tests passing

### Phase 2 (Q1 2027)
- [ ] Real USSD integration (MTN/Airtel)
- [ ] Real IVR integration
- [ ] Weather API integration
- [ ] PostgreSQL database
- [ ] Cloud deployment (AWS/Azure)
- [ ] Analytics dashboard

### Phase 3 (Q2 2027)
- [ ] Expand to other crops
- [ ] Farmer training videos
- [ ] Community forum
- [ ] SMS alerts
- [ ] Mobile apps (Android/iOS)

### Phase 4 (Q3-Q4 2027)
- [ ] Partnership with Rwanda Agriculture Board
- [ ] National disease monitoring system
- [ ] Input supplier integrations
- [ ] Cooperative management tools

---

## 👥 Contributing

### How to Contribute

1. **Fork the repository**
2. **Create feature branch**: `git checkout -b feature/amazing-feature`
3. **Make changes and test**: `pytest backend/tests -v`
4. **Commit**: `git commit -m "Add amazing feature"`
5. **Push**: `git push origin feature/amazing-feature`
6. **Open Pull Request**

### Contribution Guidelines
- Write tests for new features
- Follow existing code style
- Update documentation
- Keep commits atomic and descriptive

---

## 🐛 Troubleshooting

### AI Returns "unavailable"

**Problem**: AI status shows "unavailable" in API response

**Solutions**:
```bash
# 1. Check TensorFlow installation
python -c "import tensorflow as tf; print(tf.__version__)"

# 2. Verify Python version (must be 3.11 or 3.12)
python --version

# 3. Check model files exist
ls models/floraguard_v2.keras

# 4. Verify .env configuration
cat backend/.env | grep FLORAGUARD_AI_ENABLED

# 5. Check backend logs
# Look for "Member 1 image predictor failed"
```

### Module Not Found Errors

```bash
# Activate virtual environment first
.\venv311\Scripts\Activate.ps1  # Windows
source venv311/bin/activate     # Linux/Mac

# Then run commands
```

### Port Already in Use

```bash
# Windows - Kill process on port 8000
netstat -ano | findstr :8000
taskkill /PID <PID> /F

# Linux/Mac
lsof -ti:8000 | xargs kill -9
```

### Frontend Build Fails

```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm install
npm run dev
```

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🤝 Acknowledgments

- **Rwanda Agriculture Board**: Domain expertise and support
- **Klab Rwanda**: Training and mentorship
- **TekHer Cohort 2**: Collaboration and feedback
- **Rose Farmers**: Dataset and real-world testing
- **TensorFlow Team**: Open-source ML framework

---

## 📞 Contact

### Project Team
- **GitHub**: [Klab-TekHer-Cohort2/FloraGuard](https://github.com/Klab-TekHer-Cohort2/FloraGuard)
- **Email**: dev@floraguard.rw (placeholder)
- **Issues**: [GitHub Issues](https://github.com/Klab-TekHer-Cohort2/FloraGuard/issues)

### For Farmers
- **Support Hotline**: +250 788 XXX XXX (placeholder)
- **WhatsApp**: +250 788 XXX XXX (placeholder)

### Partnerships
- **Email**: partnerships@floraguard.rw (placeholder)

---

## 📊 Project Statistics

- **Lines of Code**: ~15,000+
- **Components**: 18 React components
- **API Endpoints**: 10+ endpoints
- **Tests**: 42 (100% passing)
- **Languages**: 3 (Kinyarwanda, English, French)
- **Supported Diseases**: 7 + healthy
- **Model Accuracy**: 87.8%
- **Training Images**: 848
- **Test Images**: 254

---

## 🎓 For Presentation

See **[PRESENTATION_TALKING_POINTS.md](./PRESENTATION_TALKING_POINTS.md)** for:
- Opening and closing statements
- Live demo script
- Technical deep-dive
- Q&A preparation
- Time allocations (10 min / 15 min versions)
- Backup plan if demo fails

---

## ⚡ Quick Links

- 🌐 **Frontend**: http://localhost:5173
- 🔧 **Backend API**: http://localhost:8000
- 📚 **API Docs**: http://localhost:8000/docs
- 📊 **Channel Simulator**: http://localhost:5173/dashboard/channels
- 📸 **Upload Page**: http://localhost:5173/upload
- 🧪 **Test Reports**: Run `pytest backend/tests -v`

---

<div align="center">

**Built with ❤️ for Rwanda's Rose Farmers**

[![GitHub](https://img.shields.io/badge/GitHub-FloraGuard-blue?logo=github)](https://github.com/Klab-TekHer-Cohort2/FloraGuard)
[![AI Status](https://img.shields.io/badge/AI-87.8%25%20Accurate-brightgreen)]()
[![Tests](https://img.shields.io/badge/tests-42%2F42%20passing-brightgreen)]()

**🌹 Protecting Rwanda's Roses, One Diagnosis at a Time 🌹**

</div>
