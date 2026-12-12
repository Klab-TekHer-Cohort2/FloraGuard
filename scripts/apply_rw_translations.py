"""Fill remaining TODO-native-review Kinyarwanda keys and add monitoring keys.

Run from the repository root:
    python scripts/apply_rw_translations.py

The script only replaces values that are exactly "TODO-native-review", so any
manually reviewed string is preserved.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

RW_PATH = ROOT / "src" / "i18n" / "rw.json"
EN_PATH = ROOT / "src" / "i18n" / "en.json"

RW_VALUES = {
    "nav.recovery": "Isubiriza",
    "recovery.eyebrow": "Gukurikirana isubiriza",
    "recovery.status.active": "Gikora",
    "recovery.status.improving": "Ari korohera",
    "recovery.status.stalled": "Yahagaritse",
    "recovery.status.worsening": "Ari kiyongera",
    "recovery.status.recovered": "Yasubiwemo ubwatsi",
    "recovery.status.closed": "Yafunzwe",
    "recovery.reliability.low": "Ubwizero budakomeye",
    "recovery.reliability.moderate": "Ubwizero buringaniye",
    "recovery.reliabilityReasons.near_zero_baseline": "Ifoto ya mbere yerekanye ibimenyetso bike cyane",
    "recovery.reliabilityReasons.ai_model_unavailable": "Modelo ya AI ntiboneka",
    "recovery.reliabilityReasons.brightness_difference": "Itandukaniro ry'urumuri hagati y'amafoto",
    "recovery.reliabilityReasons.colour_balance_difference": "Impinduka y'ibara hagati y'amafoto",
    "recovery.reliabilityReasons.no_checkins": "Nta makuru y'ikurikirana yanditswe",
    "recovery.practices.pruned_infected_parts": "Banyagije kandi batse ibyagize uburwayi",
    "recovery.practices.adjusted_watering": "Banyoye mu mpima (badahishje amazi hejuru)",
    "recovery.practices.improved_airflow": "Baneye intera n'umwuka",
    "recovery.practices.cleaned_tools": "Basukije ibikoresho byo gutema",
    "recovery.practices.removed_fallen_debris": "Batse ibyari byarahuye",
    "recovery.practices.consulted_agronomist": "Bahunze umuhanga w'ubuhinzi",
    "recovery.practices.monitored_only": "Gukurikirana gusa",
    "recovery.tips.title": "Inama zo kufata amafoto ahungana",
    "recovery.tips.sameAngle": "Koresha intera n'akamera kimwe buri ukurikirana",
    "recovery.tips.daylight": "Fata amafoto ku muruhu w'izuba atavanzemo cybane",
    "recovery.tips.sameLeaf": "Erekana urubabi cyangwa isi rimwe ryagaragaye",
    "recovery.offline.pendingTitle": "{{count}} y'ikurikirana iri mu kubikwa idatanzwe",
    "recovery.offline.pendingMessage": "Yabitswe kuri iki gikoresho; izoherezwa iyo uhujwe n'interineti.",
    "recovery.offline.queuedCount": "{{count}} iri mu kwerekeza",
    "recovery.offline.queuedToast": "Ikurikirana ryabitswe kuri iki gikoresho; ryoherezwa iyo uhujwe.",
    "recovery.offline.syncedToast": "{{count}} y'ikurikirana ryoherejwe.",
    "recovery.offline.saveButton": "Bika ikurikirana aho nta interineti",
    "recovery.list.title": "Ibipimo byanjye by'isubiriza",
    "recovery.list.subtitle": "Gukurikirana ikimera kimwe buri minsi 3–7.",
    "recovery.list.startCase": "Tangira igipimo cy'isubiriza",
    "recovery.list.deviceOnlyTitle": "Byabitswe kuri iki gikoresho gusa",
    "recovery.list.deviceOnlyMessage": "Ikode z'ibipimo n'ubufunguzi bwa nyirabyo bibitswe muri iyi browser; gusiba ibya browser bisiba urutonde.",
    "recovery.list.deviceOnlyShort": "Ubufunguzi bw'igipimo bwabitswe kuri iki gikoresho gusa.",
    "recovery.list.lookupLabel": "Fungura igipimo ukoresheje kode",
    "recovery.list.lookupPlaceholder": "urugero: FG-A2B3C4",
    "recovery.list.lookupButton": "Fungura igipimo",
    "recovery.list.emptyTitle": "Nta bipimo by'isubiriza kuri iki gikoresho",
    "recovery.list.emptyMessage": "Fata ifoto ya mbere y'ikimera cyangwa igice cyagaragaye uburwayi kugira ngo ukurikirane impinduka.",
    "recovery.list.checkinCount": "{{count}} y'ikurikirana",
    "recovery.list.checkDue": "Ikurikirana rirasabwa",
    "recovery.list.openCase": "Reba uko bigenda",
    "recovery.new.backToList": "Subira ku bipimo byanjye",
    "recovery.new.title": "Tangira igipimo cy'isubiriza",
    "recovery.new.subtitle": "Fata ifoto ya mbere y'ikimera kimwe hanyuma wemeze ikibazo.",
    "recovery.new.aiUnavailableNote": "Nta modelo ya AI ihujwe; emeza ikibazo cya rose mu buryo ubwite hasi kutangira gukurikirana.",
    "recovery.new.offlineBlockedTitle": "Huzwa interineti gutangira igipimo gishya",
    "recovery.new.offlineBlocked": "Gutangira igipimo gishya bisaba umurongo; seriveri itange kode yawe. Ikurikirana rishobora gukorwa nta interineti.",
    "recovery.new.photoLabel": "Ifoto ya mbere",
    "recovery.new.photoRequired": "Hitamo ifoto mbere yo komeza.",
    "recovery.new.problemLabel": "Ikibazo cya rose cyemejwe",
    "recovery.new.problemHint": "Hitamo ikibazo wabonye cyangwa umuhanga w'ubuhinzi yabonye.",
    "recovery.new.zonePrivacyHint": "Akarere gatu gusa — nta izina ry'urugo cyangwa GPS.",
    "recovery.new.submitButton": "Tangira gukurikirana igipimo",
    "recovery.new.createSuccess": "Igipimo {{code}} cyatangiwe.",
    "recovery.checkin.formTitle": "Ongeraho ikurikirana",
    "recovery.checkin.formSubtitle": "Byagacwa buri minsi 3–7 ku kimera kimwe.",
    "recovery.checkin.photoLabel": "Ifoto y'ikurikirana",
    "recovery.checkin.newSpotsQuestion": "Haba hari ibimenyetso bishya byagaragaye?",
    "recovery.checkin.infectedPartsRemoved": "Haba imbabi cyangwa intabyo byanyagijwe byakanitswe?",
    "recovery.checkin.actionsTaken": "Ibikorwa by'ubwiza byakozwe kuva aho herutse",
    "recovery.checkin.noteLabel": "Ibisobanuro by'uruhushya",
    "recovery.checkin.notePlaceholder": "Ibyo wabonye ku bihingwa bishya, ikirere, cyangwa gutema",
    "recovery.checkin.submitButton": "Bika ikurikirana",
    "recovery.checkin.savedToast": "Ikurikirana ryanditswe.",
    "recovery.detail.startedOn": "Yatangiye ku {{date}}",
    "recovery.detail.addCheckinButton": "Ongeraho ikurikirana",
    "recovery.detail.deleteButton": "Siba igipimo",
    "recovery.detail.notFoundTitle": "Igipimo nticyashoboye kuboneka",
    "recovery.detail.aiFallbackNotice": "Imenyekanisha rya AI ntiryagenze neza; ibimenyetso bipimwe ukoresheje ikibazo wemeje ({{problem}}).",
    "recovery.detail.healingCardTitle": "Ikigereranyo cy'isubiriza",
    "recovery.detail.healingSummary": "Ibimenyetso byagabanyijwe na {{percent}}% kuva ifoto ya mbere",
    "recovery.detail.notEnoughDamage": "Nta bimenyetso bihagije bapimwe",
    "recovery.detail.baselineDamage": "Ifoto ya mbere",
    "recovery.detail.latestDamage": "Ifoto iherutse",
    "recovery.detail.nextCheckTitle": "Ikurikirana rikurikira",
    "recovery.detail.recoveredTitle": "Ibisabwa by'isubiriza byuzuwe",
    "recovery.detail.recoveredSubtitle": "Ikurikirana indanga byerekanye ibimenyetso bike kandi nta bishya byagaragaye.",
    "recovery.detail.checkOverdue": "Ikurikirana rirasabwa — fata ifoto iyo ubishoboye.",
    "recovery.detail.checkWindowNote": "Byagacwa buri minsi 3–7 ku cyerekezo kimwe.",
    "recovery.detail.trendTitle": "Ibimenyetso ku gihe",
    "recovery.detail.trendSubtitle": "Ijanisha rya pixele zerekana ibimenyetso buri ukurikirana.",
    "recovery.detail.chartAria": "Ichati y'urubibi y'ibimenyetso ku kurikirana",
    "recovery.detail.targetThreshold": "Intumbi < {{value}}%",
    "recovery.detail.compareTitle": "Igereranya mbere na nyuma",
    "recovery.detail.compareSubtitle": "Kanda ku mutwara kugereranya ifoto ya mbere n'iherutse.",
    "recovery.detail.firstPhoto": "Iya mbere",
    "recovery.detail.latestPhoto": "Iherutse",
    "recovery.detail.firstPhotoAlt": "Ifoto ya mbere y'igipimo",
    "recovery.detail.latestPhotoAlt": "Ifoto iherutse y'ikurikirana",
    "recovery.detail.compareSliderLabel": "Gereranya ya mbere n'iherutse",
    "recovery.detail.compareSliderAria": "Umutwara wo kugereranya amafoto",
    "recovery.detail.timelineTitle": "Urutonde rw'ikurikirana",
    "recovery.detail.checkinPhotoAlt": "Ifoto y'ikurikirana {{n}}",
    "recovery.detail.visibleDamageValue": "Ibimenyetso bigaragara: {{value}}%",
    "recovery.detail.newSpotsYes": "Byagaragajwe ko hari ibimenyetso bishya",
    "recovery.detail.newSpotsNo": "Nta bimenyetso bishya",
    "recovery.detail.infectedRemovedYes": "Ibyagize uburwayi byanyagijwe",
    "recovery.detail.deleteModalTitle": "Siba iki gipimo?",
    "recovery.detail.deleteModalMessage": "Ibi bisiba burundu igipimo n'amafoto y'ikurikirana kuri seriveri.",
    "recovery.detail.secretInputLabel": "Ubufunguzi bwa nyirabyo (bwabitswe ku gikoresho cyatangiye)",
    "recovery.detail.secretInputPlaceholder": "Shyira ubufunguzi",
    "recovery.detail.deleteConfirmButton": "Yego, siba igipimo",
    "recovery.detail.secretRequired": "Ubufunguzi bwa nyirabyo busabwa kugira ngo usibe iki gipimo.",
    "recovery.detail.deletedToast": "Igipimo n'amafoto byasibwe.",
    "recovery.advice.title": "Inama z'ubwiza n'isuku",
    "recovery.advice.agronomistTitle": "Kohereza ku muhanga w'ubuhinzi",
    "recovery.advice.signsTitle": "Ibimenyetso by'isubiriza ryuzuye",
    "recovery.advice.signsSubtitle": "Ibara bya mbabi bishobora kumara; reba ibihingwa bishya byiza.",
    "recovery.dashboard.workspace": "Imiterere y'isubiriza rusange",
    "recovery.dashboard.title": "Isubiriza mu rusange",
    "recovery.dashboard.subtitle": "Imibare idatanga izina ku dutu dukurikiranijwe.",
    "recovery.dashboard.privacyTitle": "Imibare y'ibonera gusa",
    "recovery.dashboard.privacyMessage": "Nta kode, amazina y'imirimo, amafoto cyangwa GPS zigaragara kuri dashboard.",
    "recovery.dashboard.activeCases": "Ibipimo bikora",
    "recovery.dashboard.totalCases": "{{count}} by'ibipimo",
    "recovery.dashboard.casesUnit": "ibipimo",
    "recovery.dashboard.medianDays": "Iminsi y'ibanze y'isubiriza",
    "recovery.dashboard.medianDaysUnit": "iminsi (ibipimo byasubirijwe)",
    "recovery.dashboard.byProblem": "Ibipimo ukurikuye ikibazo",
    "recovery.dashboard.byZone": "Ibipimo ukurikuye akarere",
    "recovery.dashboard.empty": "Nta bipimo by'isubiriza byanditswe kugeza ubu.",
}

RW_MONITORING = {
    "title": "Igereranya rya nyuma ry'impinduka",
    "direction": {
        "IMPROVING": "Ari korohera",
        "STABLE": "Nta mpinduka ikaze",
        "WORSENING": "Ari kiyongera",
        "UNKNOWN": "Kitazwi — ipimo ryafunzwe",
    },
    "possiblyResolved": "Ikurikirana ribiri indanga byerekana ubwatsi — hashobora kuba byasubirijwe (emeza n'umuhanga w'ubuhinzi; si isubiriza ryemejwe).",
    "expertReview": "Ikurikirana ribiri ntibyashoboye kupimwa — sagura umuhanga w'ubuhinzi.",
    "pending": "Bika ifoto zindi kandi uongere ukgereranye.",
}

EN_MONITORING = {
    "title": "Latest change assessment",
    "direction": {
        "IMPROVING": "Improving",
        "STABLE": "Stable",
        "WORSENING": "Worsening",
        "UNKNOWN": "Unknown — assessment unavailable",
    },
    "possiblyResolved": "Two consecutive healthy check-ins — possibly resolved (confirm with an agronomist; this is not a confirmed recovery).",
    "expertReview": "Two consecutive check-ins could not be assessed — expert review recommended.",
    "pending": "Add another check-in to compare against the previous assessment.",
}


def main() -> None:
    rw = json.loads(RW_PATH.read_text(encoding="utf-8"))
    replaced = 0
    for dotted, value in RW_VALUES.items():
        keys = dotted.split(".")
        parent = rw
        for key in keys[:-1]:
            parent = parent[key]
        leaf = keys[-1]
        if parent[leaf] == "TODO-native-review":
            parent[leaf] = value
            replaced += 1
    rw.setdefault("recovery", {})["monitoring"] = RW_MONITORING
    rw["_meta"] = (
        "Kinyarwanda translations — remaining values still benefit from review "
        "by a native speaker."
    )
    RW_PATH.write_text(
        json.dumps(rw, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    en = json.loads(EN_PATH.read_text(encoding="utf-8"))
    en.setdefault("recovery", {})["monitoring"] = EN_MONITORING
    EN_PATH.write_text(
        json.dumps(en, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"rw placeholders replaced: {replaced}")
    print("monitoring keys added to en and rw")


if __name__ == "__main__":
    main()
