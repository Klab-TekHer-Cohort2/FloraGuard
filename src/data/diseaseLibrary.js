/**
 * FloraGuard Disease & Pest Reference Library
 *
 * Evidence-based agronomist advice for each AI-detected class.
 * Advice drawn from:
 *   - UC Integrated Pest Management Rose Guide (ipm.ucanr.edu)
 *   - University of Maryland Extension Rose Disease Guide
 *   - RHS Rose Pest and Disease guidance (rhs.org.uk)
 *   - CABI Crop Protection Compendium (cabidigitallibrary.org)
 *
 * Photos: Mendeley Rose Leaf Disease Dataset v3 (CC BY 4.0)
 * — MD Hasan Ahmad, https://data.mendeley.com/datasets/8jtfk9szbg/3
 *
 * IMPORTANT: This advice is general guidance only.
 * Always confirm serious cases with a qualified agronomist or extension officer.
 * Do not apply chemicals without reading the label and verifying local registration.
 */

export const DISEASE_LIBRARY = {
  Healthy: {
    key: 'healthy',
    photos: [
      '/reference/healthy/Fresh Leaf_1.jpg',
      '/reference/healthy/Fresh Leaf_1000.JPG',
      '/reference/healthy/Fresh Leaf_1038.JPG',
      '/reference/healthy/Fresh Leaf_1077.JPG',
      '/reference/healthy/Fresh Leaf_1115.jpg',
      '/reference/healthy/Fresh Leaf_1154.JPG',
      '/reference/healthy/Fresh Leaf_116.jpg',
      '/reference/healthy/Fresh Leaf_1192.jpg',
      '/reference/healthy/Fresh Leaf_1231.JPG',
      '/reference/healthy/Fresh Leaf_1269.JPG',
    ],
    attribution: 'Mendeley Rose Leaf Disease Dataset v3 (CC BY 4.0) – MD Hasan Ahmad',
    symptoms: [
      'Deep green, glossy leaves without spots, lesions or discolouration.',
      'Firm, well-formed buds and petals with no visible damage.',
      'Vigorous new growth; stems have no lesions or unusual colouring.',
    ],
    howToConfirm: [
      'Check the upper and lower leaf surface under good light.',
      'Inspect buds and young shoots for early signs of pests or discolouration.',
      'Compare with neighbouring plants — a single healthy plant in a troubled block may warrant closer inspection.',
    ],
    conditions: [
      'Adequate irrigation and good drainage.',
      'Proper nutrition and appropriate soil pH (6.0–6.5 for most roses).',
      'Good airflow between plants.',
    ],
    immediateActions: [
      'No treatment required. Continue routine monitoring.',
      'Record your inspection date to build a monitoring history.',
    ],
    prevention: [
      'Maintain 45–60 cm spacing between plants for good airflow.',
      'Water at the base of the plant; avoid wetting foliage.',
      'Remove fallen leaves promptly to reduce disease inoculum.',
      'Inspect weekly during the growing season for early detection.',
    ],
    whenToCallAgronomist: 'If you notice sudden unexplained yellowing, wilting or pest activity in an otherwise healthy block.',
  },

  'Black spot': {
    key: 'black_spot',
    photos: [
      '/reference/black_spot/Black Spot_1.jpg',
      '/reference/black_spot/Black Spot_1028.jpg',
      '/reference/black_spot/Black Spot_1058.jpg',
      '/reference/black_spot/Black Spot_1088.jpg',
      '/reference/black_spot/Black Spot_1118.jpg',
      '/reference/black_spot/Black Spot_1148.jpg',
      '/reference/black_spot/Black Spot_1178.jpg',
      '/reference/black_spot/Black Spot_1208.jpg',
      '/reference/black_spot/Black Spot_1238.jpg',
      '/reference/black_spot/Black Spot_124.jpg',
    ],
    attribution: 'Mendeley Rose Leaf Disease Dataset v3 (CC BY 4.0) – MD Hasan Ahmad',
    pathogen: 'Diplocarpon rosae (fungal)',
    symptoms: [
      'Circular black or dark-brown spots (3–15 mm) on the upper leaf surface, often with fringed or feathered margins.',
      'Yellow halos surrounding the spots.',
      'Leaves turn yellow and fall prematurely; severe infection defoliates the plant.',
      'Black lesions may also appear on young canes.',
    ],
    howToConfirm: [
      'Look at the upper surface of lower and middle-canopy leaves first — infection typically starts there.',
      'Spots are circular with the characteristic fringed edges; powdery mildew is white and powdery, not dark spots.',
      'Spores spread by water splash — inspect after rain or irrigation.',
    ],
    conditions: [
      'Warm temperatures (18–26 °C) with prolonged leaf wetness (7+ hours).',
      'Overhead irrigation or frequent rain.',
      'Poor airflow through the canopy.',
      'Spores overwinter on infected leaves and canes.',
    ],
    immediateActions: [
      'Remove and dispose of all infected leaves — do not compost.',
      'Remove fallen leaves from the soil surface.',
      'Stop overhead watering; switch to drip or base irrigation.',
      'Improve canopy airflow by selective pruning if heavily infected.',
    ],
    prevention: [
      'Choose resistant rose varieties where available.',
      'Apply a thick organic mulch (5 cm) under plants to reduce splash dispersal.',
      'Prune out infected canes during dormancy and disinfect tools between plants.',
      'Avoid working in the rose block when foliage is wet.',
      'Copper-based or sulphur fungicides are commonly used at first sign of disease — consult your extension officer for locally registered products and timing.',
    ],
    whenToCallAgronomist: 'When defoliation is rapid, affects more than 30% of the block, or returns despite sanitation measures.',
  },

  'Downy mildew': {
    key: 'downy_mildew',
    photos: [
      '/reference/downy_mildew/Downy_Mildew_1.jpg',
      '/reference/downy_mildew/Downy_Mildew_100.jpg',
      '/reference/downy_mildew/Downy_Mildew_1003.jpg',
      '/reference/downy_mildew/Downy_Mildew_1014.jpg',
      '/reference/downy_mildew/Downy_Mildew_1025.jpg',
      '/reference/downy_mildew/Downy_Mildew_1036.jpg',
      '/reference/downy_mildew/Downy_Mildew_1047.jpg',
      '/reference/downy_mildew/Downy_Mildew_1058.jpg',
      '/reference/downy_mildew/Downy_Mildew_1069.jpg',
      '/reference/downy_mildew/Downy_Mildew_1080.jpg',
    ],
    attribution: 'Mendeley Rose Leaf Disease Dataset v3 (CC BY 4.0) – MD Hasan Ahmad',
    pathogen: 'Peronospora sparsa (oomycete, water mould)',
    symptoms: [
      'Irregular, angular, purple-red or dark-brown lesions on the upper leaf surface.',
      'White to grey-purple, downy or fuzzy sporulation on the underside of lesions.',
      'Rapid leaf drop; in severe cases canes turn dark and die back.',
      'Stem lesions are dark, slightly sunken, and may appear as dark streaks.',
    ],
    howToConfirm: [
      'Turn the leaf over and look for the characteristic white-grey fungal growth underneath each lesion — this distinguishes downy mildew from black spot.',
      'Downy mildew progresses rapidly in cool, moist conditions.',
      'Compare with powdery mildew (white coating mainly on upper surface) — they are different diseases.',
    ],
    conditions: [
      'Cool temperatures (5–25 °C, optimal 15–21 °C) combined with high humidity or free moisture.',
      'Protected growing environments (greenhouses, polytunnels) with poor ventilation.',
      'Wet seasons or overhead irrigation.',
    ],
    immediateActions: [
      'Remove infected leaves and canes immediately; do not compost.',
      'Increase ventilation urgently — open vents and doors in covered structures.',
      'Reduce humidity by improving spacing and removing dense growth.',
      'Avoid overhead watering.',
    ],
    prevention: [
      'Maintain relative humidity below 85% in covered structures.',
      'Improve plant spacing for airflow.',
      'Monitor closely during cool, wet periods.',
      'Copper-based products and phosphonate (phosphorous acid) treatments are commonly used — consult extension officers for registered options.',
    ],
    whenToCallAgronomist: 'Downy mildew can devastate a block within days in cool wet weather. Contact an agronomist immediately if you suspect it is spreading rapidly.',
  },

  'Powdery mildew': {
    key: 'powdery_mildew',
    photos: [
      '/reference/powdery_mildew/inat_pm_112296600_0.jpg',
      '/reference/powdery_mildew/inat_pm_112296600_1.jpg',
      '/reference/powdery_mildew/inat_pm_122948523_0.jpg',
      '/reference/powdery_mildew/inat_pm_137871984_0.jpg',
      '/reference/powdery_mildew/inat_pm_137871984_1.jpg',
      '/reference/powdery_mildew/inat_pm_139047197_0.jpg',
      '/reference/powdery_mildew/inat_pm_158305493_0.jpg',
      '/reference/powdery_mildew/inat_pm_158305493_1.jpg',
      '/reference/powdery_mildew/inat_pm_184557601_0.jpg',
      '/reference/powdery_mildew/inat_pm_193951193_0.jpg',
    ],
    attribution: 'Mendeley Rose Leaf Disease Dataset v3 (CC BY 4.0) – MD Hasan Ahmad',
    pathogen: 'Sphaerotheca pannosa var. rosae (fungal)',
    symptoms: [
      'White to grey powdery coating on new leaves, buds, young shoots and stems.',
      'Affected leaves may curl, pucker or become distorted.',
      'Severely affected buds fail to open or produce distorted flowers.',
      'Unlike downy mildew, the powdery growth is mainly on the upper leaf surface.',
    ],
    howToConfirm: [
      'The white powdery coating is visually distinctive and can be rubbed off with a finger (releasing spores).',
      'Focus on new growth first — powdery mildew favours young tissue.',
      'Inspect in good light; early infections can be subtle pale patches.',
    ],
    conditions: [
      'Warm dry days (20–28 °C) alternating with cool moist nights.',
      'High nitrogen fertilisation that promotes soft lush growth.',
      'Drought stress followed by irrigation encourages outbreaks.',
      'Dense canopy with poor airflow.',
    ],
    immediateActions: [
      'Remove and dispose of heavily infected leaves and shoots.',
      'Avoid excess nitrogen fertiliser.',
      'Improve airflow through selective pruning.',
      'Wash hands and tools after working with infected plants.',
    ],
    prevention: [
      'Choose resistant or tolerant rose varieties.',
      'Prune to maintain an open canopy.',
      'Avoid late-evening irrigation that keeps foliage wet overnight.',
      'Sulphur-based fungicides and potassium bicarbonate sprays are commonly used early-season preventatives — seek extension guidance for timing and registered products.',
    ],
    whenToCallAgronomist: 'If more than 25% of new growth in a block is affected, or if infections recur despite management.',
  },

  'Grey mould (Botrytis)': {
    key: 'grey_mould',
    photos: [
      '/reference/grey_mould/inat_10000649_0.jpg',
      '/reference/grey_mould/inat_10004679_0.jpg',
      '/reference/grey_mould/inat_10004681_0.jpg',
      '/reference/grey_mould/inat_101116421_0.jpg',
      '/reference/grey_mould/inat_101116421_1.jpg',
      '/reference/grey_mould/inat_101159164_0.jpg',
      '/reference/grey_mould/inat_10194185_0.jpg',
      '/reference/grey_mould/inat_10604783_0.jpg',
      '/reference/grey_mould/inat_106807028_0.jpg',
      '/reference/grey_mould/inat_106807028_1.jpg',
    ],
    attribution: 'Mendeley Rose Leaf Disease Dataset v3 (CC BY 4.0) – MD Hasan Ahmad',
    pathogen: 'Botrytis cinerea (fungal)',
    symptoms: [
      'Brown, water-soaked blotches on petals, buds and leaves; petals turn brown and collapse.',
      'Grey, fuzzy sporulation (conidia) on affected tissue in humid conditions.',
      'Stem lesions — grey-brown, slightly sunken cankers, often girdling young stems.',
      'Flower buds fail to open ("balling") or flowers rot before they open.',
    ],
    howToConfirm: [
      'Look for the grey-brown fuzzy growth under humid or wet conditions — this is the visible spore mass.',
      'Blighted buds that have not opened and have a brown slimy or papery collapse are typical.',
      'Inspect stems at soil level and at pruning wounds for entry-point cankers.',
    ],
    conditions: [
      'High humidity (above 90% RH) and cool to moderate temperatures (15–25 °C).',
      'Free moisture on foliage and flowers from rain, dew or overhead irrigation.',
      'Dying or damaged tissue — Botrytis enters through wounds, spent flowers and stressed tissue.',
      'Poor ventilation in covered structures.',
    ],
    immediateActions: [
      'Remove and destroy all infected flowers, buds and plant material immediately — do not compost.',
      'Deadhead spent flowers promptly to remove infection entry points.',
      'Improve air circulation; open vents in greenhouses.',
      'Reduce humidity — avoid wetting flowers and foliage.',
    ],
    prevention: [
      'Remove dead and dying plant material regularly.',
      'Prune to maintain an open canopy; disinfect tools between cuts.',
      'Avoid late-day irrigation.',
      'Handle flowers gently — wounding promotes infection.',
      'Fungicide protection (e.g. fenhexamid, iprodione or biological agents) may be used pre-harvest in production settings — consult extension officers.',
    ],
    whenToCallAgronomist: 'If crop losses are significant, or if Botrytis is present in a covered structure and spreading despite management.',
  },

  'Spider mite': {
    key: 'spider_mite',
    photos: [
      '/reference/spider_mite/inat_103981290_0.jpg',
      '/reference/spider_mite/inat_103981290_1.jpg',
      '/reference/spider_mite/inat_103981290_2.jpg',
      '/reference/spider_mite/inat_104892970_0.jpg',
      '/reference/spider_mite/inat_104892970_1.jpg',
      '/reference/spider_mite/inat_104892970_2.jpg',
      '/reference/spider_mite/inat_10819353_0.jpg',
      '/reference/spider_mite/inat_10819353_1.jpg',
      '/reference/spider_mite/inat_109347956_0.jpg',
      '/reference/spider_mite/inat_109347956_1.jpg',
    ],
    attribution: 'Mendeley Rose Leaf Disease Dataset v3 (CC BY 4.0) – MD Hasan Ahmad',
    pest: 'Tetranychus urticae (two-spotted spider mite)',
    symptoms: [
      'Fine stippling or bronzing on the upper leaf surface from feeding damage.',
      'Leaves become pale, yellow-green or bronze; heavily infested leaves drop.',
      'Fine webbing on leaf undersides and shoot tips — most visible in dry conditions.',
      'Tiny cream, yellow or red mites visible under magnification on leaf undersides.',
    ],
    howToConfirm: [
      'Tap a suspected leaf over white paper — mites are visible as tiny moving dots.',
      'Use a 10× hand lens to inspect the underside of leaves near the mid-rib.',
      'Webbing and stippling together are strong indicators; stippling alone can also be thrips or other pests.',
    ],
    conditions: [
      'Hot, dry weather accelerates mite reproduction significantly.',
      'Dusty conditions and drought stress favour outbreaks.',
      'High pesticide use that eliminates natural predators (Phytoseiid mites, lacewings).',
      'Protected growing environments with low humidity.',
    ],
    immediateActions: [
      'Remove and dispose of heavily infested leaves.',
      'Apply a strong water spray to the underside of leaves — dislodges mites and reduces humidity that promotes reproduction.',
      'Increase humidity around plants through mulching and careful irrigation.',
    ],
    prevention: [
      'Conserve natural predators by avoiding broad-spectrum pesticide use.',
      'Maintain adequate soil moisture — drought-stressed plants are more susceptible.',
      'Monitor regularly with a hand lens during hot dry periods.',
      'Introduce predatory mites (Phytoseiulus persimilis) in protected environments.',
      'Sulphur, neem oil and insecticidal soap are commonly used miticides — confirm local registration.',
    ],
    whenToCallAgronomist: 'If more than 20–30% of leaves show stippling, or if natural enemy populations have been disrupted.',
  },

  Thrips: {
    key: 'thrips',
    photos: [
      '/reference/thrips/inat_122223621_0.jpg',
      '/reference/thrips/inat_122223621_1.jpg',
      '/reference/thrips/inat_146311819_0.jpg',
      '/reference/thrips/inat_146311819_1.jpg',
      '/reference/thrips/inat_163352613_0.jpg',
      '/reference/thrips/inat_163721454_0.jpg',
      '/reference/thrips/inat_166661940_0.jpg',
      '/reference/thrips/inat_166661940_1.jpg',
      '/reference/thrips/inat_167575848_0.jpg',
      '/reference/thrips/inat_168528603_0.jpg',
    ],
    attribution: 'Mendeley Rose Leaf Disease Dataset v3 (CC BY 4.0) – MD Hasan Ahmad',
    pest: 'Frankliniella occidentalis (western flower thrips) and other Frankliniella spp.',
    symptoms: [
      'Silver-white or bronze streaks and flecking on petals and young leaves.',
      'Distorted, curled or scarred petals; flowers may fail to open fully.',
      'Tiny black faecal dots on petals and leaves.',
      'Severe infestations cause bud drop or scarred, unmarketable flowers.',
      'Tiny (1–2 mm) straw-coloured or dark elongated insects visible in flowers.',
    ],
    howToConfirm: [
      'Shake an open flower head over white paper — adult and larval thrips will fall out.',
      'Use a 10× hand lens to inspect deep inside buds and petals.',
      'Black faecal specks on flower tissue are a useful secondary indicator.',
    ],
    conditions: [
      'Warm, dry conditions with temperatures above 25 °C.',
      'High populations often follow dry or drought conditions.',
      'Thrips move from surrounding vegetation and weeds into rose crops.',
      'Resistance to insecticides is common in some populations.',
    ],
    immediateActions: [
      'Remove and destroy infested flowers promptly.',
      'Control weeds around the crop, which harbour thrips populations.',
      'Install blue sticky traps to monitor adult populations (2 traps per 50 m²).',
    ],
    prevention: [
      'Use reflective mulches to disorient thrips when they land.',
      'Maintain weed-free borders around the growing area.',
      'Introduce biological control agents (Amblyseius cucumeris predatory mites) in protected environments.',
      'Avoid broad-spectrum insecticides that eliminate natural predators.',
      'Consult your extension officer for locally registered spinosad or other targeted insecticides when populations exceed threshold.',
    ],
    whenToCallAgronomist: 'If more than 5–10 thrips are found per flower, if damage is appearing on marketable blooms, or if sticky-trap counts increase rapidly week-on-week.',
  },
};

/** Map from AI output labels (as returned by normalizeReport) to library keys */
export const LABEL_TO_LIBRARY = {
  Healthy: 'Healthy',
  'Spider mite': 'Spider mite',
  Thrips: 'Thrips',
  'Powdery mildew': 'Powdery mildew',
  'Downy mildew': 'Downy mildew',
  'Grey mould (Botrytis)': 'Grey mould (Botrytis)',
  'Black spot': 'Black spot',
};
