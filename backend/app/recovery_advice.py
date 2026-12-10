"""General cultural, sanitation, and monitoring advice per rose problem class.

Every advice string in this module is marked TODO-agronomist-review and must be
reviewed by a qualified rose agronomist before field deployment.
No chemical product names, pesticide dosages, or guaranteed healing timelines are
included; chemical control decisions are explicitly referred to a local
agronomist or extension officer and local regulations.
"""

from typing import Any

ADVICE_REVIEW_TAG = "TODO-agronomist-review"
RECOMMENDED_RECHECK_MIN_DAYS = 3
RECOMMENDED_RECHECK_MAX_DAYS = 7
DEFAULT_RECHECK_DAYS = 5

GENERAL_PRACTICES = (
    "pruned_infected_parts",
    "adjusted_watering",
    "improved_airflow",
    "cleaned_tools",
    "removed_fallen_debris",
    "consulted_agronomist",
    "monitored_only",
)

# TODO-agronomist-review: all advice text below requires expert agronomic validation.
RECOVERY_ADVICE: dict[str, dict[str, Any]] = {
    "spider_mite": {
        "en": {
            "steps": [
                "Inspect the undersides of leaves closely with a hand lens or bright light for fine webbing or stippling.",  # TODO-agronomist-review
                "Prune and safely dispose of heavily damaged leaves away from healthy rose beds (do not compost).",  # TODO-agronomist-review
                "Avoid dusty, overly dry foliage around the plant base and water steadily at the root zone.",  # TODO-agronomist-review
                "Sanitise pruning shears between plants with clean water and disinfectant to limit spread.",  # TODO-agronomist-review
                "Re-check the same branch or leaf cluster every 3 to 7 days in similar daylight.",  # TODO-agronomist-review
                "Consult a local agronomist or extension officer if webbing spreads, new shoots show bronzing, or any treatment product is considered under local regulations.",  # TODO-agronomist-review
            ],
            "agronomist_referral": (
                "Any chemical or miticide decision must be made with a qualified agronomist or "
                "extension officer in line with local regulations. FloraGuard does not recommend "
                "product names or dosages."  # TODO-agronomist-review
            ),
            "signs_of_recovery": [
                "New shoots and young leaves unfold without yellow stippling or curling.",  # TODO-agronomist-review
                "No fresh webbing or tiny moving mites visible on leaf undersides.",  # TODO-agronomist-review
                "No new damaged spots across 3 consecutive check-ins.",  # TODO-agronomist-review
            ],
        },
        "rw": {
            "steps": [
                "TODO-agronomist-review: Suzuma munsi y'amababi witonze urebe niba hari udushishi duto cyangwa utudodo.",  # TODO-agronomist-review
                "TODO-agronomist-review: Kata amababi yangiritse cyane uyajugunye kure y'amaroza mazima.",  # TODO-agronomist-review
                "TODO-agronomist-review: Irinde kumena amazi hejuru y'amababi; vomerera ku mizi kandi wirinde ivumbi ryinshi.",  # TODO-agronomist-review
                "TODO-agronomist-review: Sukura ibikoresho byo gukata hagati y'igiti n'ikindi.",  # TODO-agronomist-review
                "TODO-agronomist-review: Ongera ugenzure iryo shami rimwe buri minsi 3 kugeza kuri 7 mu rumuri rwiza.",  # TODO-agronomist-review
                "TODO-agronomist-review: Baza umujyanama w'ubuhinzi niba ikibazo gikomeza cyangwa mbere yo guhitamo umuti uwo ari wo wose ukurikije amategeko.",  # TODO-agronomist-review
            ],
            "agronomist_referral": (
                "TODO-agronomist-review: Icyemezo cyose cyo gukoresha imiti kigomba gufatwa hamwe "
                "n'umujyanama w'ubuhinzi hakurikijwe amabwiriza y'igihugu."
            ),
            "signs_of_recovery": [
                "TODO-agronomist-review: Amashami mashya aza adafite utudomo tw'umuhondo.",
                "TODO-agronomist-review: Nta tudodo dushya tugaragara munsi y'amababi.",
                "TODO-agronomist-review: Nta ndwara nshya yiyongera mu isuzuma rya 3 rikurikirana.",
            ],
        },
    },
    "thrips": {
        "en": {
            "steps": [
                "Check young buds, petals, and tender shoots for silvering, scarring, or distorted growth.",  # TODO-agronomist-review
                "Remove and safely dispose of severely scarred buds and fallen flower debris.",  # TODO-agronomist-review
                "Keep weeds down around rose beds, as flowering weeds can shelter thrips.",  # TODO-agronomist-review
                "Clean cutting tools between plants and wash hands/gloves after handling affected buds.",  # TODO-agronomist-review
                "Take a follow-up photo of the same shoot or bud every 3 to 7 days.",  # TODO-agronomist-review
                "Contact an extension officer or agronomist if bud distortion continues or before choosing any registered control product.",  # TODO-agronomist-review
            ],
            "agronomist_referral": (
                "Consult an agronomist or extension officer before using any chemical control, "
                "following local agricultural regulations. No product names or doses are provided."  # TODO-agronomist-review
            ),
            "signs_of_recovery": [
                "Newly opening buds and petals show smooth edges without brown streaks.",  # TODO-agronomist-review
                "Young leaves grow without curling or silvery patches.",  # TODO-agronomist-review
                "Visible symptom area stays low with no new spots across 3 check-ins.",  # TODO-agronomist-review
            ],
        },
        "rw": {
            "steps": [
                "TODO-agronomist-review: Genzura utubuto tw'indabo n'amashami mashya urebe niba hari ibikomere by'umuringa.",
                "TODO-agronomist-review: Kata kandi ujye kure indabo n'utubuto byangiritse cyane.",
                "TODO-agronomist-review: Kuraho ibyatsi bikikije amaroza kuko bishobora guhisha udusimba.",
                "TODO-agronomist-review: Sukura imikasi n'ibikoresho nyuma yo gukata igiti kirwaye.",
                "TODO-agronomist-review: Ongera ufate ifoto y'iryo shami buri minsi 3 kugeza kuri 7.",
                "TODO-agronomist-review: Vugana n'umujyanama w'ubuhinzi niba ikibazo gikomeza cyangwa mbere yo gukoresha umuti.",
            ],
            "agronomist_referral": (
                "TODO-agronomist-review: Baza umujyanama w'ubuhinzi mbere yo gufata icyemezo cyo gukoresha imiti."
            ),
            "signs_of_recovery": [
                "TODO-agronomist-review: Utubuto dushya dufunguka neza nta bikomere.",
                "TODO-agronomist-review: Amababi mashya akura adahinamiranye.",
                "TODO-agronomist-review: Nta bwandu bushya mu masuzuma 3 akurikirana.",
            ],
        },
    },
    "powdery_mildew": {
        "en": {
            "steps": [
                "Prune and safely bag/dispose of shoots covered in white powdery coating; avoid shaking spores onto nearby plants.",  # TODO-agronomist-review
                "Water at the base of the plant earlier in the day rather than overhead so foliage dries quickly.",  # TODO-agronomist-review
                "Improve airflow by thinning crowded stems and keeping spacing clear.",  # TODO-agronomist-review
                "Clean pruning shears after trimming affected shoots.",  # TODO-agronomist-review
                "Re-check the same stems and upper leaves every 3 to 7 days.",  # TODO-agronomist-review
                "Seek advice from a local agronomist or extension officer if white coating spreads to new growth or before selecting any fungicide.",  # TODO-agronomist-review
            ],
            "agronomist_referral": (
                "Refer any fungicide or chemical intervention to a licensed agronomist or extension "
                "officer under local regulations. FloraGuard provides cultural hygiene guidance only."  # TODO-agronomist-review
            ),
            "signs_of_recovery": [
                "New leaves and stems emerge clean without white powdery patches.",  # TODO-agronomist-review
                "Existing shoots stop curling and show no fresh fungal growth.",  # TODO-agronomist-review
                "Three consecutive check-ins remain below the damage threshold with no new spots.",  # TODO-agronomist-review
            ],
        },
        "rw": {
            "steps": [
                "TODO-agronomist-review: Kata amashami ariho ifu y'umweru uyashyire mu mufuka uyajugunye kure.",
                "TODO-agronomist-review: Vomerera ku mizi mu gitondo kugira ngo amababi atuma atinda kumuka.",
                "TODO-agronomist-review: Fungura umwuka hagati y'ibiti ukata amashami abyiganira.",
                "TODO-agronomist-review: Sukura imikasi buri gihe nyuma yo gukata igiti kirwaye.",
                "TODO-agronomist-review: Genzura iryo shami buri minsi 3 kugeza kuri 7.",
                "TODO-agronomist-review: Baza umujyanama w'ubuhinzi niba uburwayi bwiyongera cyangwa mbere yo gukoresha umuti.",
            ],
            "agronomist_referral": (
                "TODO-agronomist-review: Uburyo bwose bw'imiti bugomba kwemezwa n'umujyanama w'ubuhinzi ukurikije amategeko."
            ),
            "signs_of_recovery": [
                "TODO-agronomist-review: Amababi mashya aza afite ibara ryiza nta fu y'umweru.",
                "TODO-agronomist-review: Nta bwandu bushya bukwirakwira ku mashami mashya.",
                "TODO-agronomist-review: Amasuzuma 3 akurikirana agaragaza ibimenyetso bike kandi nta bwandu bushya.",
            ],
        },
    },
    "downy_mildew": {
        "en": {
            "steps": [
                "Remove and safely dispose of affected leaves and fallen leaf litter around the base (do not leave on soil).",  # TODO-agronomist-review
                "Stop overhead watering immediately and avoid wetting leaves in the evening.",  # TODO-agronomist-review
                "Increase air circulation around the canopy and reduce prolonged leaf wetness.",  # TODO-agronomist-review
                "Disinfect pruning tools between plants and wash hands after handling infected tissue.",  # TODO-agronomist-review
                "Follow up with a photo of the same branch every 3 to 7 days, especially after humid or rainy periods.",  # TODO-agronomist-review
                "Contact an extension officer or agronomist promptly if purplish/yellow patches spread rapidly or defoliation occurs.",  # TODO-agronomist-review
            ],
            "agronomist_referral": (
                "Downy mildew can progress rapidly in humid weather; consult an agronomist or extension "
                "officer for any chemical treatment decisions and local regulatory compliance."  # TODO-agronomist-review
            ),
            "signs_of_recovery": [
                "No new angular purple-red or yellow leaf lesions appear.",  # TODO-agronomist-review
                "Leaf drop stops and new foliage remains firm and green.",  # TODO-agronomist-review
                "Three consecutive check-ins confirm low visible damage and no new spots.",  # TODO-agronomist-review
            ],
        },
        "rw": {
            "steps": [
                "TODO-agronomist-review: Kuraho amababi arwaye n'ayaguye hasi uyajugunye kure y'ubusitani.",
                "TODO-agronomist-review: Hagarika kuvomerera hejuru y'amababi cyane cyane nimugoroba.",
                "TODO-agronomist-review: Ongera umwuka uhita hagati y'ibiti kugira ngo amababi yume vuba.",
                "TODO-agronomist-review: Sukura ibikoresho byo gukata hagati y'ibiti.",
                "TODO-agronomist-review: Ongera ugenzure iryo shami buri minsi 3 kugeza kuri 7 cyane nyuma y'imvura.",
                "TODO-agronomist-review: Hamagara umujyanama w'ubuhinzi vuba niba amababi akomeza guhunguka.",
            ],
            "agronomist_referral": (
                "TODO-agronomist-review: Baza umujyanama w'ubuhinzi mbere yo gukoresha umuti uwo ari wo wose."
            ),
            "signs_of_recovery": [
                "TODO-agronomist-review: Nta mabara mashya y'umuhondo cyangwa move agaragara ku mababi.",
                "TODO-agronomist-review: Amababi arekeraho guhunguka kandi amashya akura neza.",
                "TODO-agronomist-review: Amasuzuma 3 akurikirana nta bwandu bushya.",
            ],
        },
    },
    "grey_mould": {
        "en": {
            "steps": [
                "Carefully remove and bag decaying buds, petals, and grey-fuzzy stems without shaking spores onto other blooms.",  # TODO-agronomist-review
                "Clear fallen petals and dead plant material from the bed surface.",  # TODO-agronomist-review
                "Avoid overhead watering and improve ventilation around flowers and dense foliage.",  # TODO-agronomist-review
                "Sanitise secateurs/shears after every cut on infected tissue.",  # TODO-agronomist-review
                "Re-check the plant every 3 to 7 days, especially during cool, damp conditions.",  # TODO-agronomist-review
                "Consult an agronomist or extension officer if stem dieback continues or before applying any registered treatment.",  # TODO-agronomist-review
            ],
            "agronomist_referral": (
                "Any chemical control choice must be guided by a qualified agronomist or extension "
                "officer following local regulations. No product names or dosages are listed."  # TODO-agronomist-review
            ),
            "signs_of_recovery": [
                "No fuzzy grey mould on buds, petals, or pruning cuts.",  # TODO-agronomist-review
                "Pruning wounds stay dry and clean without dark dieback.",  # TODO-agronomist-review
                "No new spots across 3 consecutive check-ins with low visible damage.",  # TODO-agronomist-review
            ],
        },
        "rw": {
            "steps": [
                "TODO-agronomist-review: Kata witonze indabo n'amashami bibora ubishyire mu mufuka ubyigizayo.",
                "TODO-agronomist-review: Sukura indabo n'amababi byaguye ku butaka.",
                "TODO-agronomist-review: Irinde kumena amazi ku ndabo kandi wongere umwuka mu biti.",
                "TODO-agronomist-review: Sukura imikasi buri gihe nyuma yo gukata ahari uburwayi.",
                "TODO-agronomist-review: Ongera ugenzure buri minsi 3 kugeza kuri 7 mu gihe cy'ubukonje cyangwa ubushuhe.",
                "TODO-agronomist-review: Baza umujyanama w'ubuhinzi niba ikibazo gikomeza cyangwa mbere yo gukoresha umuti.",
            ],
            "agronomist_referral": (
                "TODO-agronomist-review: Icyemezo cyo gukoresha imiti gifatwa hamwe n'umujyanama w'ubuhinzi."
            ),
            "signs_of_recovery": [
                "TODO-agronomist-review: Nta ruhu rw'ikigina rugaragara ku ndabo cyangwa aho wakase.",
                "TODO-agronomist-review: Amashami akomeza kumuka neza nta kubora.",
                "TODO-agronomist-review: Amasuzuma 3 akurikirana agaragaza nta bwandu bushya.",
            ],
        },
    },
    "black_spot": {
        "en": {
            "steps": [
                "Pick off and safely dispose of spotted leaves and collect all fallen leaves around the plant base.",  # TODO-agronomist-review
                "Avoid splash-back from overhead watering; water gently at soil level in the morning.",  # TODO-agronomist-review
                "Thin overcrowded canes lightly to improve airflow and speed up leaf drying.",  # TODO-agronomist-review
                "Clean tools between plants after pruning infected foliage.",  # TODO-agronomist-review
                "Photo-check the same branch every 3 to 7 days to confirm spots are not spreading.",  # TODO-agronomist-review
                "Consult a local agronomist or extension officer if yellowing and defoliation worsen or before deciding on any fungicide.",  # TODO-agronomist-review
            ],
            "agronomist_referral": (
                "Note: existing black spots on old leaves do not fade away — monitor whether new growth "
                "stays clean. Refer any chemical spray decision to an agronomist or extension officer "
                "and local regulations."  # TODO-agronomist-review
            ),
            "signs_of_recovery": [
                "New leaves remain green without dark circular spots or yellow halos.",  # TODO-agronomist-review
                "No new spots appearing on mid or upper canopy foliage.",  # TODO-agronomist-review
                "Three consecutive check-ins show low damaged fraction and no new spots.",  # TODO-agronomist-review
            ],
        },
        "rw": {
            "steps": [
                "TODO-agronomist-review: Sarura amababi ariho utudomo tw'umukara n'ayaguye hasi uyajugunye kure.",
                "TODO-agronomist-review: Vomerera buhoro ku mizi mu gitondo wirinde ko amazi atarukira ku mababi.",
                "TODO-agronomist-review: Gabanya amashami abyiganira kugira ngo umwuka uhite neza.",
                "TODO-agronomist-review: Sukura ibikoresho byo gukata hagati y'igiti n'ikindi.",
                "TODO-agronomist-review: Ongera ufate ifoto y'iryo shami buri minsi 3 kugeza kuri 7.",
                "TODO-agronomist-review: Baza umujyanama w'ubuhinzi niba utudomo dukomeza kwiyongera cyangwa mbere yo gukoresha umuti.",
            ],
            "agronomist_referral": (
                "TODO-agronomist-review: Utudomo twamaze ku mababi ashaje ntitugenda; reba niba amashami mashya aza ari mazima. Baza umujyanama w'ubuhinzi mbere yo gukoresha imiti."
            ),
            "signs_of_recovery": [
                "TODO-agronomist-review: Amababi mashya akura ari icyatsi nta tudomo tw'umukara.",
                "TODO-agronomist-review: Nta bwandu bushya bugaragara ku mababi yo hejuru.",
                "TODO-agronomist-review: Amasuzuma 3 akurikirana agaragaza nta tudomo dushya.",
            ],
        },
    },
    "healthy": {
        "en": {
            "steps": [
                "Continue routine visual checks every 3 to 7 days on new shoots and leaf undersides.",  # TODO-agronomist-review
                "Keep watering at the base and clear fallen plant debris regularly.",  # TODO-agronomist-review
                "Sanitise pruning tools between beds to keep plants healthy.",  # TODO-agronomist-review
                "Contact a local agronomist or extension officer if unexpected spots, webbing, or curling appear.",  # TODO-agronomist-review
            ],
            "agronomist_referral": (
                "No treatment needed when plants are healthy. Consult an agronomist or extension officer "
                "if symptoms develop later."  # TODO-agronomist-review
            ),
            "signs_of_recovery": [
                "Foliage remains uniformly green with vigorous new shoots.",  # TODO-agronomist-review
                "No spots, webbing, powdery coating, or distorted buds.",  # TODO-agronomist-review
            ],
        },
        "rw": {
            "steps": [
                "TODO-agronomist-review: Komeza kugenzura amashami mashya n'munsi y'amababi buri minsi 3 kugeza kuri 7.",
                "TODO-agronomist-review: Komeza kuvomerera ku mizi kandi usukure amababi yaguye.",
                "TODO-agronomist-review: Sukura imikasi mbere yo gukata mu yindi mirima.",
                "TODO-agronomist-review: Baza umujyanama w'ubuhinzi niba ubonye ibimenyetso bishya.",
            ],
            "agronomist_referral": (
                "TODO-agronomist-review: Nta muti ukenewe igihe igiti ari kizima. Baza umujyanama w'ubuhinzi niba haje ibimenyetso."
            ),
            "signs_of_recovery": [
                "TODO-agronomist-review: Amababi agumana ibara ry'icyatsi kibisi n'amashami mashya meza.",
                "TODO-agronomist-review: Nta tudomo, utudodo, cyangwa ifu y'umweru.",
            ],
        },
    },
}


def get_recovery_advice(problem: str) -> dict[str, Any]:
    """Return structured English & Kinyarwanda advice for a problem class."""
    entry = RECOVERY_ADVICE.get(problem) or RECOVERY_ADVICE["healthy"]
    return {
        "problem": problem if problem in RECOVERY_ADVICE else "healthy",
        "review_status": ADVICE_REVIEW_TAG,
        "recommended_recheck_window_days": [
            RECOMMENDED_RECHECK_MIN_DAYS,
            RECOMMENDED_RECHECK_MAX_DAYS,
        ],
        "recommended_recheck_days": DEFAULT_RECHECK_DAYS,
        "en": {
            "steps": list(entry["en"]["steps"]),
            "agronomist_referral": entry["en"]["agronomist_referral"],
            "signs_of_recovery": list(entry["en"]["signs_of_recovery"]),
        },
        "rw": {
            "steps": list(entry["rw"]["steps"]),
            "agronomist_referral": entry["rw"]["agronomist_referral"],
            "signs_of_recovery": list(entry["rw"]["signs_of_recovery"]),
        },
    }
