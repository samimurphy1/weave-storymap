# Collecting storymap responses in Google Sheets

Readers can answer optional polls and questions as they read. When this is set up, every answer goes into a Google Sheet, which also builds the metrics for internal reporting. People who give an email address and tick "Email me a copy" get their answers by email when they press **Submit and finish**.

Setup takes about 10 minutes and needs a Google account. Use a team account, so the Sheet does not depend on one person.

## 1. Make the Sheet and add the script

1. Create a new Google Sheet, for example "W.E.A.V.E storymap responses".
2. Open **Extensions → Apps Script**.
3. Delete the starter code, paste in everything from `Code.gs` (in this folder) and click **Save**.

## 2. Create the tabs

1. In the function menu at the top, pick **setup** and click **Run**.
2. Google asks you to allow the script to edit the Sheet. Approve it.
3. Back in the Sheet you now have four tabs: **Metrics**, **Answers**, **Participants** and **Ratings**.

## 3. Publish the collector

1. Click **Deploy → New deployment**, choose the gear icon and pick **Web app**.
2. Set **Execute as: Me** and **Who has access: Anyone**. "Anyone" is needed so readers without a Google account can send answers.
3. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

## 4. Connect the storymap

1. Open `config.js` in the storymap folder.
2. Paste the URL into `responsesEndpoint`, for example:
   `responsesEndpoint: "https://script.google.com/macros/s/AKfy…/exec",`
3. Upload the storymap folder to your web server again.

To test, open the storymap, join in with your own email, answer a poll, press **Save my answers**, then go to the end and press **Submit and finish**. A row appears in **Answers** within a few seconds, and the email copy arrives shortly after.

## What each tab holds

- **Metrics**: totals updated automatically: participants, anonymous versus named, completion rate, participants by role and by guide, average WPS ratings compared with the 2026 session, and counts for every poll option.
- **Answers**: one row per person per question, and one row per ticked option for multiple-choice polls (a later change replaces the earlier answer), with the section, question, answer and the person's role, affiliation and country. Filter or pivot this tab for deeper reporting.
- **Participants**: one row per person, updated as they go: their details if they gave them, which sections they completed or skipped, how many WPS statements they rated, whether they finished and when their copy was emailed.
- **Ratings**: one row per WPS statement each person rated.

## Good to know

- **Privacy.** The Sheet holds names and emails. Share it only with the people who need it, and delete personal details when you no longer need them. The storymap tells readers that answers are collected by the team for internal reporting, and that name and email are optional.
- **Changes to the script** only take effect after **Deploy → Manage deployments → Edit → Version: New version → Deploy**. The URL stays the same.
- **Spam.** The collector accepts posts from anyone who has the URL. If junk rows appear, filter them out, or make a new deployment, which gives a new URL, and update `config.js`.
- **Without the Sheet.** If `responsesEndpoint` is empty, the storymap still works. Answers are kept on the reader's own device and shown in their summary, and they can download a copy. Nothing reaches the team.
