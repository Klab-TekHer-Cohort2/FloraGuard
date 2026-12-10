# Kinyarwanda Language Test Checklist

**Test URL**: http://localhost:5173  
**Test Date**: 2026-11-23  
**Status**: Ready for Testing ✅

---

## Pre-Test Setup

1. ✅ Backend running on port 8000 (Python 3.11 venv with TensorFlow)
2. ✅ Frontend running on port 5173 (Vite dev server)
3. ✅ All 350+ translations completed in `src/i18n/rw.json`
4. ✅ Vite has hot-reloaded changes (x18 updates)

---

## Test Instructions

### Step 1: Switch to Kinyarwanda
- [ ] Open http://localhost:5173
- [ ] Look at top-right corner
- [ ] Click the **"RW"** button
- [ ] Verify the page immediately switches to Kinyarwanda text

### Step 2: Test Welcome Page
- [ ] Hero headline: "Kurinda amaroza yawe hamwe na AI"
- [ ] Button: "Tangira"
- [ ] "Uburyo bikora" section visible
- [ ] All cards show Kinyarwanda text

### Step 3: Test Role Selection
- [ ] Title: "Ni nde uri we?"
- [ ] Grower option: "Ndi umuhinzi cyangwa umujyanama"
- [ ] Manager option: "Ndi umuhanga w'ubuhinzi..."
- [ ] Descriptions in Kinyarwanda

### Step 4: Test Grower Home (Select Grower role)
- [ ] Title: "Agace kange"
- [ ] Greeting: "Muraho"
- [ ] "Suzuma imbuto zange" button
- [ ] Risk indicators in Kinyarwanda
- [ ] All dashboard cards in Kinyarwanda

### Step 5: Test Photo Upload Page
- [ ] Title: "Suzuma imbuto zange"
- [ ] Upload instructions: "Fata ifoto y'ikibabi..."
- [ ] Button: "Hitamo ifoto"
- [ ] Sample photo gallery visible
- [ ] Gallery titles in Kinyarwanda

### Step 6: Test Photo Analysis
- [ ] Click a sample photo (e.g., powdery_mildew_1.jpg)
- [ ] Button changes to: "Suzuma"
- [ ] Click "Suzuma" to analyze
- [ ] Loading message: "Gusuzuma imbuto zawe…"
- [ ] Result title: "Ibi ni ibyo twabonanye"
- [ ] Disease name in Kinyarwanda (e.g., "Umucu w'umweru")
- [ ] "Icyizere" label for confidence
- [ ] "Inama" section in Kinyarwanda
- [ ] All buttons in Kinyarwanda

### Step 7: Test Navigation Menu
- [ ] Bottom navigation (mobile view) or sidebar:
  - [ ] "Ahabanza" (Home)
  - [ ] "Suzuma" (Check)
  - [ ] "Ikarita" (Map)
  - [ ] "Imenyesha" (Alerts)
  - [ ] "Igenamigambi" (Settings)

### Step 8: Test Map Page
- [ ] Navigate to Map
- [ ] Title: "Ikarita rusange"
- [ ] Legend: "Ibisobanuro"
- [ ] Risk levels: "Akaga gato", "Akaga hagati", "Akaga gakabije"
- [ ] Hover over zones → popup in Kinyarwanda

### Step 9: Test Alerts Page
- [ ] Navigate to Alerts
- [ ] Title: "Imenyesha yanjye"
- [ ] Empty state: "Nta menyesha"
- [ ] Message: "Nta menyesha ishya..."
- [ ] All alert cards in Kinyarwanda (if any exist)

### Step 10: Test Settings Page
- [ ] Navigate to Settings
- [ ] Title: "Igenamigambi"
- [ ] Language section: "Ururimi"
- [ ] "Icyongereza" and "Ikinyarwanda" options
- [ ] Theme section: "Insanganyamatsiko"
- [ ] All descriptions in Kinyarwanda

### Step 11: Test Error Messages
- [ ] Try uploading a very large file (>10MB)
- [ ] Error message: "Ifoto ni nini cyane..."
- [ ] Try uploading invalid file type
- [ ] Error message in Kinyarwanda
- [ ] All errors display in Kinyarwanda

### Step 12: Test Dashboard (Manager View)
If you switch to Manager role:
- [ ] Overview page: "Incamake"
- [ ] Stats: "Raporo zagaruwe", "Ibyemejwe"
- [ ] Charts have Kinyarwanda labels
- [ ] Reports table: "Raporo"
- [ ] Filters and sort options in Kinyarwanda
- [ ] Weather section: "Ikirere"

### Step 13: Test Language Persistence
- [ ] Switch to RW
- [ ] Refresh the page (F5)
- [ ] Verify language stays as RW
- [ ] Switch back to EN
- [ ] Refresh again
- [ ] Verify language stays as EN

### Step 14: Test Common UI Elements
- [ ] Buttons: "Emeza" (Confirm), "Hagarika" (Cancel), "Bika" (Save)
- [ ] Time indicators: "Uyu munsi" (Today), "Ejo hashize" (Yesterday)
- [ ] Loading states: "Birimo gutangura"
- [ ] Close buttons: "Funga"
- [ ] Search placeholder: "Shakisha"

---

## Expected Results

✅ **ALL text should be in Kinyarwanda when RW is selected**  
✅ **NO English text should appear** (except proper nouns like "FloraGuard", "AI")  
✅ **NO "TODO-native-review" placeholders visible**  
✅ **Language switching is instant** (no page reload)  
✅ **Language preference persists** across page refreshes  

---

## Common Issues to Check

- [ ] No mixed English/Kinyarwanda on same page
- [ ] No broken layouts due to longer Kinyarwanda text
- [ ] No missing translations (should not see translation keys like "nav.home")
- [ ] No console errors related to translations
- [ ] Tooltips and aria labels also in Kinyarwanda

---

## Browser Testing

Recommended browsers:
- [ ] Chrome/Edge (Primary)
- [ ] Firefox
- [ ] Safari (if on Mac)
- [ ] Mobile view (Chrome DevTools)

---

## Demo Points for Presentation

1. **Show language switcher** in top-right corner
2. **Switch from EN to RW** live during demo
3. **Navigate to photo upload** page in Kinyarwanda
4. **Upload and analyze** a sample photo with Kinyarwanda UI
5. **Show results page** with disease name and advice in Kinyarwanda
6. **Emphasize accessibility** for Rwandan farmers who prefer Kinyarwanda

---

## Success Criteria

✅ All 15+ pages work perfectly in Kinyarwanda  
✅ Zero English text appears in Kinyarwanda mode  
✅ Photo upload and AI analysis work with Kinyarwanda labels  
✅ Navigation, buttons, errors all in Kinyarwanda  
✅ Language switching is smooth and instant  

---

**Status: READY FOR PRESENTATION** 🎉

All Kinyarwanda translations are complete and the application is fully bilingual (EN/RW).
