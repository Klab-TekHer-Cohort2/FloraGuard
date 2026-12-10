# FloraGuard Real IVR Integration Plan

**Target Market**: Rwanda  
**Primary Telecom Providers**: MTN Rwanda, Airtel Rwanda  
**Status**: Planning Phase  
**Implementation Timeline**: 3-6 months

---

## Executive Summary

This document outlines the complete plan to transform FloraGuard's IVR simulator into a production-ready Interactive Voice Response system integrated with Rwandan telecom providers, enabling farmers with basic phones to report rose diseases via voice calls.

---

## Current State vs. Target State

### Current State (Simulator Only)
❌ Web-based UI simulator  
❌ No voice/audio system  
❌ No telecom integration  
❌ No phone number to dial  
❌ No DTMF tone detection  
❌ Testing only via web interface  

### Target State (Production IVR)
✅ Real phone calls to dedicated number  
✅ Pre-recorded voice prompts in Kinyarwanda & English  
✅ DTMF (keypad tone) detection  
✅ Telecom provider integration (MTN/Airtel)  
✅ Call Detail Records (CDR)  
✅ 24/7 automated operation  
✅ Accessible from any basic phone  

---

## Recommended Approach

### Primary Provider: Africa's Talking ⭐
- Africa-focused telephony platform
- Rwanda support available
- Cost: ~$0.03-0.08/minute
- Website: https://africastalking.com/
- Easier than direct telecom integration

### Short Code: Partner with MTN/Airtel
- Get dedicated short code (e.g., 789, 7XX)
- One-time setup: $500-1,000 per provider
- Monthly rental: $50-100 per provider

---

## Implementation Timeline

### Phase 1: Planning & Approval (Weeks 1-4)
- Contact MTN Rwanda & Airtel Rwanda
- Get short code allocation
- Sign agreements with Africa's Talking
- Budget: $11,500-13,000 setup

### Phase 2: Audio Content (Weeks 3-6)
- Record 20 audio files (10 prompts × 2 languages)
- Professional voice talent: $200-500
- Format: MP3, 8kHz, mono

### Phase 3: Backend Development (Weeks 5-8)
- Integrate Africa's Talking SDK
- Build IVR flow endpoints
- Session management with Redis
- Call Detail Records logging

### Phase 4: Integration & Testing (Weeks 9-10)
- Sandbox testing
- User Acceptance Testing (5-10 farmers)
- Load testing (50 concurrent calls)

### Phase 5: Pilot Launch (Weeks 11-12)
- 50-100 farmers in Musanze District
- Monitor metrics & gather feedback
- Refine system

### Phase 6: Full Launch (Week 13+)
- National rollout
- Marketing campaign
- 24/7 operations

---

## Technical Architecture

```
┌─────────────────┐
│  Farmer's Phone │  Dials: 789
└────────┬────────┘
         │
         ▼
┌─────────────────────────┐
│   MTN/Airtel Network    │
└────────┬────────────────┘
         │ SIP/HTTP
         ▼
┌─────────────────────────┐
│   Africa's Talking      │
│   Voice Gateway         │
└────────┬────────────────┘
         │ REST API
         ▼
┌─────────────────────────┐
│   FloraGuard Backend    │
│   FastAPI + Logic       │
└────────┬────────────────┘
         │
         ▼
┌─────────────────────────┐
│   Database + Audio      │
└─────────────────────────┘
```

---

## Audio Files Needed (10 prompts × 2 languages = 20 files)

### Core Prompts

1. **welcome.mp3**
   - KIN: "Muraho, ukaze kuri FloraGuard..."
   - ENG: "Welcome to FloraGuard..."

2. **language_select.mp3**
   - KIN: "Kanda 1 ku Kinyarwanda, cyangwa kanda 2 ku Cyongereza"
   - ENG: "Press 1 for Kinyarwanda, or press 2 for English"

3. **disease_menu.mp3**
   - Lists 7 disease options (1-7 on keypad)

4. **severity_menu.mp3**
   - Low (1), Medium (2), High (3)

5. **location_prompt.mp3**
   - "Enter your area code..."

6. **confirmation.mp3**
   - "Your report has been submitted..."

7. **error.mp3**
   - "An error occurred..."

8. **invalid_input.mp3**
   - "Invalid input. Try again..."

9. **goodbye.mp3**
   - "Thank you. Goodbye."

10. **timeout.mp3**
    - "Session timeout..."

**Storage**: `backend/audio/ivr/en/` and `backend/audio/ivr/rw/`

---

## Call Flow

```
1. Farmer dials 789
   ↓
2. Welcome message plays
   ↓
3. Language selection (1=KIN, 2=ENG)
   ↓
4. Disease menu (1-7)
   ↓
5. Severity level (1-3)
   ↓
6. Area code input (4 digits)
   ↓
7. Confirmation message
   ↓
8. Report saved to database
   ↓
9. Goodbye & call ends
```

**Duration**: ~2 minutes per call

---

## Cost Breakdown

### One-Time Setup
| Item | Cost (USD) |
|------|------------|
| MTN short code | $500-1,000 |
| Airtel short code | $500-1,000 |
| Legal & compliance | $300-500 |
| Voice recording | $200-500 |
| Development (160 hrs) | $8,000 |
| Testing (40 hrs) | $2,000 |
| **TOTAL** | **$11,500-13,000** |

### Monthly Ongoing
| Item | Cost (USD/month) |
|------|------------------|
| Short code rental | $100-200 |
| Call minutes (500 calls × 2 min) | $50 |
| Africa's Talking | $20-50 |
| Server hosting | $30-50 |
| Maintenance (20 hrs) | $1,000 |
| **TOTAL** | **$1,200-1,350** |

### Cost per Report
- **IVR**: ~$0.10 per report (2 min × $0.05/min)
- **USSD**: ~$0.02-0.05 per session
- **Smartphone**: $0.00 (farmer's data)

---

## Backend Code Example

```python
# Integration with Africa's Talking
import africastalking

africastalking.initialize(
    username="floraguard",
    api_key="atsk_xxxxxxxxxxxx"
)

voice = africastalking.Voice

@app.post("/api/ivr/incoming")
async def handle_incoming_call(request: Request):
    """Handle incoming call from farmer"""
    response = '<?xml version="1.0" encoding="UTF-8"?>'
    response += '<Response>'
    response += '<GetDigits timeout="10" finishOnKey="#" '
    response += 'callbackUrl="https://floraguard.rw/api/ivr/menu">'
    response += '<Play url="https://floraguard.rw/audio/ivr/en/welcome.mp3"/>'
    response += '</GetDigits>'
    response += '</Response>'
    
    return Response(content=response, media_type="text/xml")

@app.post("/api/ivr/menu")
async def handle_menu_selection(request: Request):
    """Process DTMF digit input"""
    data = await request.form()
    digit = data.get('dtmfDigits')
    
    # Route to appropriate handler
    if digit == '1':
        # Play disease menu
        pass
    elif digit == '2':
        # Play English welcome
        pass
    # ... etc
```

---

## Success Metrics

### Technical KPIs
- Call Success Rate: >95%
- Average Call Duration: <2 minutes
- System Uptime: >99.5%
- Audio Quality: >4/5 rating

### Business KPIs
- Adoption Rate: 30% of farmers use IVR in 6 months
- User Satisfaction: >4/5 stars
- Cost per Report: <$0.15
- Repeat Usage: >40% make 2+ reports

---

## Regulatory Requirements (Rwanda)

### RURA (Rwanda Utilities Regulatory Authority)
- Service registration required
- Data protection compliance (Law N°058/2021)
- Consumer protection measures
- Quality of service standards

**Contact**: 
- Website: https://www.rura.rw/
- Email: info@rura.rw
- Phone: +250 252 584562

**Documents Needed**:
- Service description
- Technical architecture
- Data protection policy
- Pricing structure

---

## Alternative: Hybrid USSD+Voice

### Lower Cost Option
1. Farmer dials *789# (USSD text menu)
2. Submits report via USSD (~$0.02)
3. System calls back with voice confirmation
4. Expert calls for follow-up

**Benefits**:
- Much cheaper ($0.02 vs $0.10 per report)
- Simpler infrastructure
- Still includes voice callback
- Lower ongoing costs

**When to Use**:
- Budget constraints significant
- Farmer literacy acceptable
- Voice callback sufficient

---

## Immediate Next Steps

### Week 1 Actions
1. ✅ Document completed (this file)
2. ⏳ Contact MTN Rwanda business solutions
   - Email: corporate@mtn.rw
   - Request: IVR integration docs + pricing

3. ⏳ Contact Airtel Rwanda
   - Email: enterprise@rw.airtel.com
   - Request: IVR integration docs + pricing

4. ⏳ Contact Africa's Talking
   - Website: https://africastalking.com/
   - Request: Rwanda service availability + pricing

5. ⏳ Review RURA requirements
   - https://www.rura.rw/
   - Understand approval process

6. ⏳ Budget approval
   - Present costs to stakeholders
   - Allocate $13k setup + $1.2k/month

---

## Risks & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| High per-minute costs | High | Negotiate bulk rates, optimize flow |
| Telecom API downtime | High | Fallback to USSD |
| Low farmer adoption | High | Training, free pilot period |
| Audio quality poor | Medium | Professional recording, 8kHz |
| Regulatory delays | Medium | Early RURA engagement |

---

## Contacts & Resources

### Telecom Providers
- **MTN Rwanda**: corporate@mtn.rw, https://www.mtn.rw/
- **Airtel Rwanda**: enterprise@rw.airtel.com, https://www.airtel.rw/

### Technology Partners
- **Africa's Talking**: https://africastalking.com/
- **Alternative**: Twilio (more expensive)

### Regulatory
- **RURA**: info@rura.rw, +250 252 584562, https://www.rura.rw/

### Voice Talent
- Contact local radio stations
- Kinyarwanda + English native speakers
- Budget: $200-500 for 20 audio files

---

## Appendix: Full Call Scripts

### English Welcome
```
"Welcome to FloraGuard, the rose disease reporting system for farmers. 
To report a disease, press 1. To hear this message again, press 9."
```

### Kinyarwanda Welcome
```
"Muraho, ukaze kuri FloraGuard, sisitemu yo gufasha abahinzi b'amaroza. 
Kanda 1 kugira ngo umenyeshe ikibazo cy'amaroza yawe. 
Kanda 9 kugira ngo wumve ubutumwa kongera."
```

### Disease Menu (English)
```
"Which disease are you observing on your roses?
Press 1 for Powdery Mildew - white powder on leaves
Press 2 for Spider Mites - tiny red insects
Press 3 for Thrips - small black insects
Press 4 for Downy Mildew - yellow spots on leaves
Press 5 for Grey Mould - grey fuzzy growth
Press 6 for Black Spot - black spots on leaves
Press 7 if your roses are healthy
Press 9 to hear this menu again"
```

### Disease Menu (Kinyarwanda)
```
"Hitamo indwara urimo ubona ku maroza yawe:
Kanda 1 ku mucu w'umweru - umupfu w'umweru ku mababi
Kanda 2 ku nzoya z'inzoka nto - udukoko dutukura duto
Kanda 3 ku thrips - udukoko tw'umukara duto
Kanda 4 ku mucu utukura - umucu w'umuhondo ku mababi
Kanda 5 ku mucu w'umukara - umucu w'umukara
Kanda 6 ku mbeba nzizi - imbeba nzizi ku mababi
Kanda 7 niba amaroza ari meza
Kanda 9 kugira ngo wumve menu kongera"
```

---

**Document Version**: 1.0  
**Date**: 2026-11-23  
**Status**: Planning Phase  
**Next Review**: After provider meetings  

---

**For questions or updates, contact the FloraGuard development team.**
