# Istiqāmah: Habits

A private habit tracker for Qur’ān, Tahajjud, reading, exercise, medication and blood pressure, anchored to the prayer times of Port Harcourt (Muslim World League).

Your data stays on your phone, in the browser's storage. Nothing is sent to a server, except what you choose: reminder titles and times to your own Google Calendar, and an encrypted backup to your own Google Drive.

---

## 1. Put it online (GitHub Pages, free, one time)

1. Sign in at github.com, tap **+ → New repository**, name it `istiqamah`, set it to **Public** (Pages is free only for public repositories; your *data* is never in the repository, only the app code), and tap **Create repository**.
2. On the new repository page, tap **uploading an existing file**.
3. Drag in **everything inside this folder**: `index.html`, `styles.css`, `sw.js`, `manifest.webmanifest`, `README.md`, and the `js` and `icons` folders. Keep the folder structure: `js/app.js` must stay in `js`. Tap **Commit changes**.
4. Go to **Settings → Pages**. Under *Build and deployment*, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
5. Wait 1–2 minutes. Your app is at `https://YOUR-USERNAME.github.io/istiqamah/`.

## 2. Install it on your Android phone

1. Open that address in **Chrome**.
2. Tap **Install app** when it appears, or use **⋮ → Add to Home screen → Install**.
3. Open Istiqāmah from the home-screen icon. From now on it opens full screen and works without internet.
4. In the app: **More → Prayer times → Use my location** (or keep the Port Harcourt preset), and check that today's times match your local masjid. Adjust by a minute or two per prayer if needed.
5. **More → Reminders & alarms**: connect Google Calendar (section 5 below) and install the MacroDroid alarm macro (section 6). That is what wakes you for Tahajjud even when the app is closed.
6. Android: **Settings → Apps → Chrome → Battery → Unrestricted** makes the in-app notifications more reliable.

## 3. Back up your data

Your data lives only on this phone. If you clear Chrome's data, uninstall the app or lose the phone, it is gone unless you have a backup.

- **More → Backup → Save backup file (.json)** downloads a `.json` file with everything. Keep it in Google Drive or send it to yourself.
- **Share backup to Drive / WhatsApp** opens Android's share sheet, so you can save it straight to Drive or WhatsApp yourself.
- **Automatic monthly backup** (on by default, More → Backup): once a month, the first time you tap anywhere in the app, a backup file is saved to your phone's **Downloads** folder by itself, and a copy is kept inside the app (the last 3 are listed under *Copies inside the app*). Chrome needs a tap before it may save a file, which is why it waits for your first tap.
- The Downloads file stays on the phone. Every few months, move one to Google Drive so you are covered if the phone is lost.
- If no backup has happened for 35 days, the Today screen reminds you.
- **Encrypted Google Drive backup** (More → Backup → Google Drive): see section 8. This is the one that survives a lost phone without you doing anything.
- **To restore** (new phone, reinstall): install the app, then **More → Backup → Restore from a backup file** and pick the `.json`, or use **Restore from Drive**.
- The BP and medication CSV files and the doctor PDF are for sharing, not for restoring.

## 4. Updating the app

When a new version is uploaded to GitHub, the app picks it up in the background. **The new version shows on the second launch.** Close and reopen once more. Your data is not touched by updates.

## 5. Google Calendar auto-sync (free, one time, about 10 minutes)

The app fills a separate calendar called **Istiqāmah** with the next 3 weeks of reminders at the exact prayer-based times, and keeps it up to date. It can only see and change calendars it created itself, never your other calendars.

Google needs a free "Client ID" that says the request comes from your app. Do this once, on a computer if possible:

1. Go to **console.cloud.google.com** and sign in with the Google account whose calendar you use.
2. Top bar → project picker → **New project**, name it `Istiqamah`, **Create**, then select it.
3. Search bar → **Google Calendar API** → **Enable**.
4. Menu → **APIs & Services → OAuth consent screen** (may be called **Google Auth Platform → Branding**). Choose **External**, app name `Istiqamah`, your email as support and developer contact, then **Save**. Under **Audience**, leave it in **Testing** and add your own Google address under **Test users**.
5. **Clients** (or **Credentials → Create credentials → OAuth client ID**): type **Web application**.
   - **Authorized JavaScript origins**: `https://thedockayofficial-beep.github.io`
   - **Authorized redirect URIs**: `https://thedockayofficial-beep.github.io/istiqamah/` (the app shows this address with a Copy button; it must match exactly, including the final `/`).
   - **Create**, then copy the **Client ID** (it ends in `.apps.googleusercontent.com`). You do not need the client secret.
6. In the app: **More → Reminders & alarms → paste the Client ID → Save → Connect Google Calendar**.
7. Google shows *"Google hasn't verified this app"*. That is expected for your own private app: tap **Continue**, tick the calendar permission, **Continue**. You come back to the app and it syncs.

After that:
- The app re-syncs when you tap **Sync now**, and the Today screen asks you to when your habits, medicines or times change, or once a week.
- Google's sign-in lasts an hour, so a sync may open the Google screen for a quick tap. Your data never leaves the phone except the reminder titles and times sent to your own calendar.
- If you added daily repeating events by hand before, delete them in Google Calendar so you don't get each reminder twice.
- **Disconnect** removes the link; you can choose to delete the Istiqāmah calendar too.

## 6. Real ringing alarms with MacroDroid (free)

A web app cannot ring your phone like an alarm clock. The free **MacroDroid** app can: when an Istiqāmah calendar event whose title starts with ⏰ begins, it sets a 1-minute alarm in your Clock app, which rings at full volume like any alarm.

1. Install **MacroDroid** from the Play Store.
2. On the phone, open the macro link you were given (macrodroidlink.com) and tap **Import**. The macro is called *Istiqāmah alarms*.
3. Give MacroDroid the **Calendar** permission when asked.
4. Android: **Settings → Apps → MacroDroid → Battery → Unrestricted**.
5. In Istiqāmah, **More → Reminders & alarms**: tap ⏰ next to the reminders that should ring (Tahajjud and medicines ring by default). Then **Sync now**.

Each alarm may stay in your Clock app's alarm list afterwards (switched off); you can clear old ones from time to time. MacroDroid's free version allows up to 5 macros, so this one fits.

## 7. Other reminder options

- **In-app notifications** (the toggle) only fire while the app is open or recently in the background. Android may stop them. Treat them as a bonus.
- **Download reminders.ics** gives 30 days of exact prayer-anchored events for any calendar app.
- Without the sync you can still tap **Add** next to a reminder to put it in Google Calendar by hand as a daily repeating event. Prayer times drift over the year, so re-add them every month or two.

## 8. Encrypted Google Drive backup (free)

Uses the same Google Client ID as the calendar sync (section 5). One extra step in Google Cloud:

1. At **console.cloud.google.com**, check the top bar shows your **Istiqamah** project.
2. Search **Google Drive API** → **Enable**.
3. Optional but tidy: **Google Auth Platform → Data Access → Add or remove scopes**, tick `.../auth/drive.appdata` and `.../auth/calendar.app.created`, **Update**, **Save**.

In the app, **More → Backup → Google Drive (encrypted)**:

1. Choose a **passphrase** (8+ characters) and **write it down**. Your data is encrypted on the phone with it before upload. Google cannot read the backup, and without the passphrase nobody can open it, including you.
2. Tap **Back up to Drive now**. The first time, Google asks you to allow "See, create and delete its own configuration data in your Google Drive": that is the app's private hidden folder only, not your files.
3. Leave **Back up to Drive automatically** on. It backs up quietly (at most once a day) whenever you are signed in, for example right after a calendar sync, and the Today screen reminds you after a week.

**New phone:** install the app → More → Reminders & alarms → paste the Client ID → More → Backup → type the same passphrase → **Restore from Drive**.

The backup lives in Drive's hidden app folder, so it isn't in your file list. To delete it: drive.google.com → ⚙ Settings → **Manage apps** → Istiqamah → **Delete hidden app data**.

## 9. Morning 10, shortcuts, khatm card and Bluetooth monitor

- **Morning 10** (Today → Exercise card → *Morning 10*, More → Exercise, or the home-screen shortcut): a guided 10-minute bodyweight circuit for working mornings. One minute of arm circles, then 2 rounds of squats, reverse lunges, push-ups, mountain climbers and a wall sit (40 seconds each, 15 seconds rest). Each move has an animated figure and a form cue; a countdown ring, beeps and vibration mark every change, and it can say the moves out loud. The screen stays on while it runs. **Gentle** swaps in wall push-ups and marching, with shorter work and longer rests. When you finish, enter your push-ups and it saves to the exercise log, keeping your daily streak and counting as a strength day.

- **Home-screen shortcuts:** long-press the Istiqāmah icon for *Read Qur'ān*, *Check my BP*, *Morning 10*, *My steps*, *Today's medicines* and *Log 50 push-ups* (some phones show only the first four). Drag one onto the home screen for one-tap access. (Android doesn't allow widgets for web apps; this is the closest thing.) If they don't appear after an update, remove the app icon and install again from Chrome; your data is kept.
- **Share my khatm:** Qur'ān tab → **Share my khatm card** makes a picture of your progress (or a completed khatm) to share on WhatsApp or save. Nothing is shared unless you tap Share.
- **Bluetooth BP monitor (beta):** Health → Blood pressure → **Import from a Bluetooth monitor**. Works with monitors that use the standard Bluetooth blood-pressure service (many Omron, A&D and Beurer models). Put the monitor in pairing/transfer mode, tap Connect, pick it in the list, then tick and save the readings. Some models only talk to their own app; then keep typing readings in.


## 10. Steps tracker (counts with the app closed)

**Where:** Health → **Steps** (also More → Exercise → Steps, the *My steps* home-screen shortcut, and today's count on the Exercise card on Today).

**How it counts in the background:** a web app can't read the phone's sensors while it is closed, so the counting is done by your phone's built-in step-counter chip, which counts all day anyway. The free **MacroDroid** macro *Istiqāmah steps* reads that chip every 15 minutes (and at 23:58), keeps today's total and the last 6 days, and shows a quiet **“Steps today: …”** notification. Tap the notification and the app opens and saves the numbers. If you don't tap it for a few days, the next tap still fills in up to 6 earlier days.

**Set up (once, about 3 minutes):**
1. Install **MacroDroid** from the Play Store (the same app as the alarms).
2. On the phone, open **https://macrodroidlink.com/m/GpgE49DogLt_** and import the macro (the link works until 11 Dec 2026). After that, use the file `macros/istiqamah-steps.macro` from this repo, or the **download the macro file** link in Health → Steps: open it with MacroDroid.
3. Allow **Physical activity** when MacroDroid asks.
4. Settings → Apps → MacroDroid → Battery → **Unrestricted** (otherwise Android may pause it).

**Good to know:**
- It starts from 0 when the macro is first installed; earlier days can be typed in with **Enter steps**.
- The midnight split is accurate to about 15 minutes (steps taken between the last reading and midnight count for the next day).
- A phone restart is handled; a few steps around the restart may be missed.
- A number you type in for a day is kept even if the phone later sends a different one. Delete it in History to go back to the phone count.
- Phone step counts are estimates, not medical measurements. If your doctor gave you an activity target, use that as your goal.

---

## Test checklist (on your phone)

Tick each one. Use a test entry, then delete it with the undo button or edit it.

**Install & basics**
- [ ] App installs from Chrome and opens full screen from the icon.
- [ ] Turn on airplane mode, close and reopen: the app still opens with your data.
- [ ] Today shows the correct Gregorian and Hijri dates and the next prayer with a live countdown.
- [ ] Prayer times match your masjid within a few minutes (adjust in More → Prayer times if not).
- [ ] Android back button closes a sheet or sub-page instead of leaving the app.
- [ ] More → Appearance: light, dark and auto themes all look right.

**Qur’ān**
- [ ] Quick chip (e.g. +2 pages) logs and shows an Undo toast; Undo removes it.
- [ ] Log by sūrah/āyah range: the page count hint looks right and the bookmark moves.
- [ ] The Qur’ān tab shows the khatm %, pace and finish date.

**Tahajjud**
- [ ] Tapping the Tahajjud circle on Today logs Witr (the minimum, half dot); opening the card and logging Tahajjud with rak‘at shows gold.
- [ ] The last-third time shown matches (Maghrib → Fajr) ÷ 3.

**Reading**
- [ ] Add a book, log pages, add a takeaway; search finds it in More → Library.

**Exercise**
- [ ] Log a 30-minute walk; the weekly ring moves toward 150 min. Strength days count toward 2.
- [ ] More → Exercise log → **+ Add earlier days**: enter your streak (e.g. 1289) and the date it counts up to. Today's card then shows the flame with the full number.
- [ ] Tap the Exercise circle on Today: it logs **50 push-ups** (your minimum) and the toast shows your streak. Change the minimum in More → Habits & targets.

**Medication**
- [ ] Add your real medicines with their real schedules (copy exactly what your doctor told you).
- [ ] Mark a dose taken; marking it more than an hour late says "Taken late".
- [ ] Skip a dose with a reason; it shows as skipped, not missed.

**Blood pressure**
- [ ] Guided check: 5-minute rest timer → reading 1 → 1-minute wait → reading 2 → average saved.
- [ ] A test reading of 185/125 shows the red "contact a doctor/emergency" message (then delete it).
- [ ] The chart shows 7/30/90 days; the doctor report opens and **Save as PDF** produces a PDF.
- [ ] BP CSV downloads and opens in Sheets.

**Streaks & reviews**
- [ ] More → Excused days: mark a day for illness/travel; it does not break streaks.
- [ ] Progress shows streaks, consistency %, best days and observations after a week of data.

**Look & feel**
- [ ] Today shows the sun (or the moon at night) moving along the arc between the prayers.
- [ ] The row of coloured rings under it fills as you log each habit.
- [ ] Ticking a habit gives a small burst of stars (not shown if Android's "Remove animations" is on).
- [ ] The Qur’ān tab shows the 30-juz’ map filling in; Progress shows the stacked rings and the calendar heatmaps.
- [ ] Health → Blood pressure shows the gauge with the needle on your latest reading.

**Reminders & backup**
- [ ] More → Reminders & alarms → Connect: after Google's screens you land back in the app and it says how many events it added. Google Calendar now has an **Istiqāmah** calendar with the next 3 weeks.
- [ ] A Google Calendar reminder fires at the right time with the app closed.
- [ ] With MacroDroid imported: an event marked ⏰ rings as a real alarm (test by marking a reminder due in the next few minutes, syncing, and waiting).
- [ ] Save backup file → file saved. Restore it on another browser/phone: everything comes back.
- [ ] More → Backup shows *Automatic monthly backup* switched on, with the next date.
- [ ] More → Backup → Google Drive: set the passphrase, **Back up to Drive now** says "Backed up to Google Drive ✓".
- [ ] On a second phone or browser: paste the Client ID, type the passphrase, **Restore from Drive** brings everything back. A wrong passphrase says so and changes nothing.

**Extras**
- [ ] Morning 10: the figures move, the ring counts down, it beeps at each change, and the phone screen stays on. Finishing and saving adds it to the exercise log and the streak.
- [ ] Long-press the app icon: the four shortcuts appear, and *Check my BP* opens the guided check.
- [ ] Qur'ān tab → Share my khatm card: the picture shows your page, juz' and both dates; Share opens WhatsApp etc.
- [ ] Steps: after importing the MacroDroid macro, a “Steps today” notification appears within 15 minutes; tapping it opens Health → Steps with the same number. Walk for a few minutes, wait 15 minutes, tap again: the number goes up.
- [ ] (If you have a Bluetooth monitor) Import from a Bluetooth monitor: readings arrive and save with the right time.

---

## Possible future improvements

Done in v1.5 (see section 9): ~~encrypted sync to your own Google Drive~~ (as an encrypted backup you restore on another phone), ~~home-screen access~~ (as long-press shortcuts; true widgets need a native app), ~~Bluetooth BP monitor import~~ (beta), ~~"share my khatm" card~~.

Still open:
- **True background alarms without MacroDroid:** a small native Android wrapper (Trusted Web Activity or Capacitor) could ring Tahajjud alarms by itself and add a real home-screen widget with today's rings. Needs Android Studio and a Play Console account (one-time $25) or sideloading.
- **Two-phone live sync:** today's Drive backup is one-way (backup → restore). Merging changes from two phones would need conflict handling.
- **Murāja‘ah planner:** spaced revision of memorised pages (revisit after 1, 3, 7, 14, 30 days) with "due today" on the Today screen.
- **Sunnah fasting reminders:** Mondays and Thursdays, Ayyām al-Bīḍ (13–15 of each Hijri month), ‘Āshūrā’ and ‘Arafah, using the Hijri calendar the app already has.
- **Medicine refill countdown:** enter how many tablets are in the pack; the app counts down and reminds you to get more before you run out.
- **Audio for murāja‘ah:** play the sūrah you are revising.
- **Full Arabic interface** (currently English with Arabic where it matters).
- **Year in review:** a Ramaḍān or year-end summary card (pages read, khatms, nights of qiyām, BP trend) built from your own data.
- **Encrypted share with your doctor:** a link to a one-off BP report instead of sending a PDF.
