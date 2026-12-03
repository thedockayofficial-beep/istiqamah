// Static reference data: Qur'an tables (604-page Madani mushaf), prayers, defaults.

export const SURAH_NAMES = [
  'Al-Fātiḥah','Al-Baqarah','Āl ‘Imrān','An-Nisā’','Al-Mā’idah','Al-An‘ām','Al-A‘rāf','Al-Anfāl','At-Tawbah','Yūnus',
  'Hūd','Yūsuf','Ar-Ra‘d','Ibrāhīm','Al-Ḥijr','An-Naḥl','Al-Isrā’','Al-Kahf','Maryam','Ṭā-Hā',
  'Al-Anbiyā’','Al-Ḥajj','Al-Mu’minūn','An-Nūr','Al-Furqān','Ash-Shu‘arā’','An-Naml','Al-Qaṣaṣ','Al-‘Ankabūt','Ar-Rūm',
  'Luqmān','As-Sajdah','Al-Aḥzāb','Saba’','Fāṭir','Yā-Sīn','Aṣ-Ṣāffāt','Ṣād','Az-Zumar','Ghāfir',
  'Fuṣṣilat','Ash-Shūrā','Az-Zukhruf','Ad-Dukhān','Al-Jāthiyah','Al-Aḥqāf','Muḥammad','Al-Fatḥ','Al-Ḥujurāt','Qāf',
  'Adh-Dhāriyāt','Aṭ-Ṭūr','An-Najm','Al-Qamar','Ar-Raḥmān','Al-Wāqi‘ah','Al-Ḥadīd','Al-Mujādilah','Al-Ḥashr','Al-Mumtaḥanah',
  'Aṣ-Ṣaff','Al-Jumu‘ah','Al-Munāfiqūn','At-Taghābun','Aṭ-Ṭalāq','At-Taḥrīm','Al-Mulk','Al-Qalam','Al-Ḥāqqah','Al-Ma‘ārij',
  'Nūḥ','Al-Jinn','Al-Muzzammil','Al-Muddaththir','Al-Qiyāmah','Al-Insān','Al-Mursalāt','An-Naba’','An-Nāzi‘āt','‘Abasa',
  'At-Takwīr','Al-Infiṭār','Al-Muṭaffifīn','Al-Inshiqāq','Al-Burūj','Aṭ-Ṭāriq','Al-A‘lā','Al-Ghāshiyah','Al-Fajr','Al-Balad',
  'Ash-Shams','Al-Layl','Aḍ-Ḍuḥā','Ash-Sharḥ','At-Tīn','Al-‘Alaq','Al-Qadr','Al-Bayyinah','Az-Zalzalah','Al-‘Ādiyāt',
  'Al-Qāri‘ah','At-Takāthur','Al-‘Aṣr','Al-Humazah','Al-Fīl','Quraysh','Al-Mā‘ūn','Al-Kawthar','Al-Kāfirūn','An-Naṣr',
  'Al-Masad','Al-Ikhlāṣ','Al-Falaq','An-Nās'
];

export const SURAH_AYAHS = [
  7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,
  112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,
  54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,
  14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,
  29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,
  11,8,3,9,5,4,7,3,6,3,5,4,5,6
];

// Page on which each surah starts (King Fahd Complex 604-page Madani mushaf).
export const SURAH_START_PAGE = [
  1,2,50,77,106,128,151,177,187,208,221,235,249,255,262,267,282,293,305,312,
  322,332,342,350,359,367,377,385,396,404,411,415,418,428,434,440,446,453,458,467,
  477,483,489,496,499,502,507,511,515,518,520,523,526,528,531,534,537,542,545,549,
  551,553,554,556,558,560,562,564,566,568,570,572,574,575,577,578,580,582,583,585,
  586,587,587,589,590,591,591,592,593,594,595,595,596,596,597,597,598,598,599,599,
  600,600,601,601,601,602,602,602,603,603,603,604,604,604
];

export const MUSHAF_PAGES = 604;

export function juzStartPage(juz) { return juz === 1 ? 1 : 2 + (juz - 1) * 20; }
export function juzEndPage(juz) { return juz === 30 ? 604 : juzStartPage(juz + 1) - 1; }
export function juzOfPage(p) { return p < 22 ? 1 : Math.min(30, Math.floor((p - 2) / 20) + 1); }

// Approximate page of an ayah, interpolated inside its surah.
export function pageOfAyah(surah, ayah) {
  const s = surah - 1;
  const start = SURAH_START_PAGE[s];
  const next = s < 113 ? SURAH_START_PAGE[s + 1] : 605;
  const span = Math.max(0, next - start);
  const frac = (Math.max(1, ayah) - 1) / SURAH_AYAHS[s];
  return Math.min(604, Math.max(start, Math.round(start + frac * (span || 1))));
}

export function surahOfPage(p) {
  let s = 0;
  for (let i = 0; i < 114; i++) if (SURAH_START_PAGE[i] <= p) s = i;
  return s + 1;
}

export const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const PRAYER_LABEL = {
  fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Ẓuhr', asr: '‘Aṣr', maghrib: 'Maghrib', isha: '‘Ishā’',
  sleep: 'Before sleep', lastThird: 'Last third of the night'
};
export const PRAYER_AR = {
  fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء',
  sleep: 'قبل النوم', lastThird: 'الثلث الأخير'
};

export const METHODS = {
  MWL: { name: 'Muslim World League', fajr: 18, isha: 17 },
  Egyptian: { name: 'Egyptian General Authority', fajr: 19.5, isha: 17.5 },
  Karachi: { name: 'Univ. of Islamic Sciences, Karachi', fajr: 18, isha: 18 },
  ISNA: { name: 'ISNA (North America)', fajr: 15, isha: 15 },
  UmmAlQura: { name: 'Umm al-Qurā, Makkah', fajr: 18.5, ishaMin: 90 }
};

export const HIJRI_MONTHS = [
  'Muḥarram', 'Ṣafar', 'Rabī‘ al-Awwal', 'Rabī‘ al-Thānī', 'Jumādā al-Ūlā', 'Jumādā al-Ākhirah',
  'Rajab', 'Sha‘bān', 'Ramaḍān', 'Shawwāl', 'Dhū al-Qa‘dah', 'Dhū al-Ḥijjah'
];

export const HABIT_IDS = ['quran', 'tahajjud', 'reading', 'exercise', 'meds', 'bp'];

export const HABIT_META = {
  quran:    { name: 'Qur’ān',          ar: 'القرآن',      icon: 'quran' },
  tahajjud: { name: 'Tahajjud',        ar: 'قيام الليل',  icon: 'moon' },
  reading:  { name: 'Reading',         ar: 'القراءة',     icon: 'book' },
  exercise: { name: 'Exercise',        ar: 'الرياضة',     icon: 'run' },
  meds:     { name: 'Medication',      ar: 'الدواء',      icon: 'pill' },
  bp:       { name: 'BP check',        ar: 'ضغط الدم',    icon: 'heart' }
};

export const EXERCISE_TYPES = {
  pushups: 'Push-ups', circuit: 'Morning 10 circuit', walk: 'Walk', run: 'Run', cycling: 'Cycling', gym: 'Gym / strength', sports: 'Sports', other: 'Other'
};

export function defaultSettings(todayKey) {
  return {
    id: 'settings',
    version: 1,
    startDate: todayKey,
    name: '',
    location: { label: 'Port Harcourt, Nigeria', lat: 4.8156, lng: 7.0498, tz: 1 },
    method: 'MWL',
    asr: 1, // 1 = standard (Shāfi‘ī / Mālikī / Ḥanbalī), 2 = Ḥanafī
    adjust: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
    hijriOffset: 0,
    sleep: '22:00',
    theme: 'auto',
    weekStart: 1, // Monday
    bpTarget: { sys: 130, dia: 80 },
    exerciseTarget: { minutes: 150, strengthDays: 2 },
    tahajjudAlarmOffset: 20, // minutes after the last third begins
    ramadan: 'auto', // 'auto' | 'on' | 'off'
    quranBookmark: { tilawah: 0, hifz: 0, murajaah: 0 },
    khatm: { startedAt: todayKey, targetDate: '', completed: [] },
    lastBackup: '',
    habits: {
      quran:    { active: true, unit: 'pages', min: 1, full: 20, anchor: { prayer: 'fajr', rel: 'after', offset: 10 }, days: [0,1,2,3,4,5,6] },
      tahajjud: { active: true, anchor: { prayer: 'lastThird', rel: 'after', offset: 20 }, days: [0,1,2,3,4,5,6] },
      reading:  { active: true, unit: 'pages', min: 5, full: 20, anchor: { prayer: 'isha', rel: 'after', offset: 30 }, days: [0,1,2,3,4,5,6] },
      exercise: { active: true, min: 10, minKind: 'pushups', minReps: 50, full: 30, anchor: { prayer: 'asr', rel: 'after', offset: 15 }, days: [0,1,2,3,4,5,6] },
      meds:     { active: true },
      bp:       { active: true, min: 1, full: 2, anchor: { prayer: 'fajr', rel: 'after', offset: 5 }, days: [0,1,2,3,4,5,6] }
    }
  };
}
