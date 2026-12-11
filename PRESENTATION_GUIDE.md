# FloraGuard - Presentation Guide (Quick Reference)

**Date**: November 23, 2026  
**Status**: ✅ READY  
**URLs**: 
- Frontend: http://localhost:5173
- Backend: http://localhost:8000

---

## ⚡ Quick Start (Before Presentation)

### 1. Verify Servers Running
```bash
# Check if running (should see 2 processes)
Get-Process | Where-Object {$_.ProcessName -like "*node*" -or $_.ProcessName -like "*python*"}
```

### 2. Open Browser Tabs
- Tab 1: http://localhost:5173 (Main demo)
- Tab 2: http://localhost:5173/dashboard/channels (USSD/IVR)

---

## 🎤 10-Minute Demo Flow

### Part 1: Introduction (2 min)
1. **Open**: http://localhost:5173
2. **Say**: "FloraGuard - AI-powered disease detection for Rwandan rose growers"
3. **Show**: Hero section with tagline
4. **Click**: Language switcher (EN → RW → EN)
5. **Highlight**: "Full Kinyarwanda support - 350+ translations"

### Part 2: User Journey (5 min)
1. **Click**: "I am a grower or advisor"
2. **Navigate**: Check Roses page
3. **Show**: Sample photo gallery
4. **Click**: powdery_mildew_1.jpg
5. **Click**: "Analyze" button
6. **Wait**: ~3 seconds (AI processing)
7. **Show Result**:
   - Disease: Powdery Mildew
   - Confidence: 88.43%
   - Advice section
8. **Switch language**: Click RW button
9. **Show**: Same result in Kinyarwanda

### Part 3: Advanced Features (2 min)
1. **Navigate**: Map view
2. **Show**: Interactive disease map
3. **Navigate**: Alerts page
4. **Show**: Community notifications

### Part 4: Multi-Channel (1 min)
1. **Navigate**: Dashboard → Channels
2. **Show**: USSD simulator (*XXX#)
3. **Show**: IVR simulator (voice call)
4. **Explain**: "For farmers with basic phones"

---

## 💬 Key Talking Points

### Opening (30 seconds)
"FloraGuard uses AI to help Rwandan rose farmers detect diseases early. Upload a photo, get instant diagnosis in Kinyarwanda or English. 87.8% accurate."

### Problem Statement
- Rose diseases reduce yields 20-40%
- Farmers lack early detection tools
- Expert visits delayed and expensive

### Our Solution
- **Instant AI diagnosis** (87.8% accurate)
- **Free smartphone access**
- **Bilingual** (Kinyarwanda + English)
- **Multi-channel** (Smartphone + USSD + IVR planned)

### Innovation Highlights
1. First ML model for Rwandan rose diseases
2. 350+ Kinyarwanda translations
3. Community disease mapping
4. Multi-channel accessibility
5. 87.8% AI accuracy

---

## 📊 Key Statistics to Mention

- **87.8%** AI accuracy (223/254 test images)
- **350+** Kinyarwanda translations
- **7** disease types detected
- **848** training images
- **42/42** tests passing
- **~$0.00** cost per smartphone report
- **3-6 months** to real IVR (planned)

---

## ❓ Expected Questions & Answers

### Q: How accurate is the AI?
**A**: 87.8% overall. Best on Grey Mould (97.9%) and Thrips (100% precision). We're collecting more data to improve Black Spot detection.

### Q: Does it work offline?
**A**: Yes! PWA technology allows offline photo capture. Reports sync when internet returns.

### Q: What about farmers without smartphones?
**A**: We have USSD (*XXX#) and IVR (voice call) planned. Working with MTN/Airtel Rwanda for integration. Timeline: 3-6 months.

### Q: How much does it cost farmers?
**A**: Free! Smartphone version uses their data. USSD ~$0.02/report. IVR ~$0.10/report (when launched).

### Q: What languages are supported?
**A**: English and Kinyarwanda. 350+ translations complete. Easy to add more languages.

### Q: How was the AI trained?
**A**: 848 rose images from Rwanda. MobileNetV2 architecture with transfer learning. 10 epochs, 60% confidence threshold.

### Q: Can experts verify reports?
**A**: Yes! Dashboard allows experts to review, confirm, or dismiss reports. Expert callback feature planned.

### Q: What's next?
**A**: 
1. Field testing (50 farmers, Musanze)
2. RURA approval for IVR
3. MTN/Airtel partnership
4. National rollout

---

## 🛠️ Technical Details (If Asked)

### Frontend
- React 18 + Vite
- Tailwind CSS
- Leaflet maps
- PWA support

### Backend
- Python 3.11 + FastAPI
- TensorFlow 2.22
- SQLite database

### AI Model
- MobileNetV2 + ImageNet
- 224×224 input
- 7 classes output
- 87.8% test accuracy

---

## 🚨 Troubleshooting (Just in Case)

### Backend Not Responding
```bash
cd c:\Users\HP\Downloads\FloraGuard
.\venv311\Scripts\Activate.ps1
python -m uvicorn backend.app.main:app --reload --port 8000
```

### Frontend Not Loading
```bash
cd c:\Users\HP\Downloads\FloraGuard
npm run dev
```

### AI Model Not Loading
- Check: models/floraguard_v2.keras exists
- Check: venv311 Python 3.11 active
- Check: TensorFlow installed

---

## 📝 Closing Statement

"FloraGuard demonstrates how AI and mobile technology can empower Rwandan farmers. With 87.8% accuracy and full Kinyarwanda support, we're ready to help farmers protect their roses and improve yields. Thank you!"

---

## 📄 Documentation References

- Technical: AI_BACKEND_COMPONENTS.md
- IVR Plan: IVR_INTEGRATION_PLAN.md
- Translations: KINYARWANDA_TRANSLATIONS_COMPLETE.md
- Testing: TEST_REPORT.md

---

**Good luck with your presentation! 🎉**
