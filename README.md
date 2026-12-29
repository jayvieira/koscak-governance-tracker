# Koscak governance tracker

A compliance tracker for one Canadian public company. It covers filing deadlines, forms, capital, committees, minutes, directors and officers, securities held, policies and duties.

The company, people and figures included are fictional.

## Publish it with GitHub Pages

1. Add all of these files to the top level of a repository.
2. Open **Settings**, then **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, then your main branch and the `/ (root)` folder. Save.
4. After a minute or two, the Pages screen shows the link to share.

To run it on your own computer, start a web server in this folder (for example `python3 -m http.server`) and open the address it shows. Opening `index.html` directly will not load the sample data.

## Where records are kept

- Everything a person enters, including uploaded PDFs, stays in their own browser. It is not sent to GitHub or shared with other visitors.
- Each visitor starts with the sample company and has a separate copy.
- Clearing the browser's data deletes the records. Use **Download backup** and **Restore backup** in the menu to keep a copy or move to another computer.
- There is no sign-in. Do not add confidential records to the repository.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page and styles |
| `app.js` | Screens and forms |
| `rules.js` | Deadline rules, official links, form fields and duties |
| `standalone.js` | Browser storage, backup and restore |
| `sample-data.json` | The fictional company |
| `files/` | Sample PDFs |

## Before relying on it

Deadlines and legal references are general information, not legal advice. Have a lawyer check them in `rules.js` before use.
