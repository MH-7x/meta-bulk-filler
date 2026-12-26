# Meta Bulk Filler

A Chrome extension that fills the **Bulk schedule posts** page in Meta Business Suite from your Excel sheet and image folder.

If you plan social posts in a spreadsheet, you no longer have to copy each caption, attach each image and set each date by hand. Choose the posts, press one button, and check the result. Publishing stays in your hands: the extension never presses Meta's final button.

![Version](https://img.shields.io/badge/version-2.0.0-0b6b61) ![Manifest](https://img.shields.io/badge/Manifest-V3-13262f) ![Chrome](https://img.shields.io/badge/Chrome-116%2B-13262f)

<p align="center">
  <img src="screenshots/02-choose-posts.png" width="360" alt="Side panel with posts 1 to 5 selected, each showing its image, date and status">
</p>

## What it does

For every post you select, it:

1. attaches the matching image from your folder,
2. adds the post text, keeping line breaks, emoji, hashtags and links,
3. switches the row from **Publish now** to **Schedule**, and
4. sets the date and time from your sheet.

It adds rows to the Meta page as needed and leaves your **Post to** selection as it is.

## Features

| Feature | How it helps |
|---|---|
| Range selection | Fill posts 15 to 20, the next 10 not yet filled, all ready posts, or any you tick |
| Checks before filling | Flags missing images, empty text, and dates that are past or too far ahead |
| Image previews | See each thumbnail and full caption before anything reaches Meta |
| Search and filters | View all, ready, problem or filled posts |
| Time zone conversion | Enter times in UAE time and have them converted to your computer's time |
| Stop and retry | Pause after the current post, or resume from the one that failed |
| Filled history | Remembers what you have filled, even after Chrome restarts |
| Excel template | Download a ready-made sheet from the help panel |

## Installation

1. Download and unzip the project into a folder you plan to keep.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** in the top right corner.
4. Click **Load unpacked** and choose the `meta-bulk-filler` folder.
5. Pin **Meta Bulk Filler** to your toolbar.

To update, replace the files in that folder, click the reload icon on the extension card, then reload your Meta tab.

## Prepare your files

### Excel sheet

Save an `.xlsx` file with these columns on the first sheet:

| Date | Post Content | Image Name |
|---|---|---|
| 03/12/2026 06:30 | Villa Movers in Dubai ... | 1-villa-movers-in-dubai.png |
| 05/12/2026 18:00 | Office Relocation Without Downtime ... | 2-office-relocation.png |

* **Date:** an Excel date cell, or text in `DD/MM/YYYY HH:MM` format.
* **Post Content:** the full caption. Use `Alt + Enter` for a new line inside a cell.
* **Image Name:** the file name including its extension, such as `.png` or `.jpg`.

### Image folder

Put your images in one folder. Names should match the sheet. Differences in capital letters are accepted when only one file can match.

## How to use it

Before you start, open Meta Business Suite, select the correct business page, and go to **Bulk schedule posts**. Then click the extension icon to open the side panel.

### 1. Add your files

Choose or drop your Excel file, then select the image folder.

<img src="screenshots/01-start.png" width="320" alt="Start screen with fields for the Excel file and image folder">

### 2. Choose your posts

Enter a **From** and **To** number and click **Select range**, use a shortcut button, or tick posts yourself. Posts with problems are left out of ranges and shortcuts unless you tick them.

Selected posts fill the Meta page from the top. If you choose posts 15 to 20, they go into rows 1 to 6.

### 3. Confirm and fill

Check the page name and post numbers, then click **Yes, fill them**. Keep the Meta tab in front while the extension works.

| Confirm | Filling |
|:---:|:---:|
| <img src="screenshots/03-confirm.png" width="300" alt="Confirmation showing the page name and selected posts"> | <img src="screenshots/04-filling.png" width="300" alt="Progress bar while the third of five posts is filled"> |

### 4. Review and publish

Read through every row on the Meta page. When you are satisfied, publish or schedule the batch yourself.

<img src="screenshots/05-done.png" width="320" alt="Success message after five posts were filled">

> [!WARNING]
> A row that could not be scheduled may still say **Publish now**, and pressing Meta's publish button would post it immediately. The side panel lists these rows. Delete them or set their date first.

"Filled" means the extension completed the row without warnings. It does not confirm that the post was published.

## Settings

<img src="screenshots/06-settings.png" width="320" alt="Settings for sheet time zone, scheduling limit and filled history">

| Setting | Default | Description |
|---|---|---|
| Times in my sheet are | My computer's time | Choose **UAE time (UTC+4)** to convert sheet times automatically |
| Latest date to schedule | 29 days | Posts further ahead are marked as issues. Accepts 1 to 75 |
| Clear "Filled" history | | Marks every post as not filled |

Meta's scheduling limit can differ from the default. If Meta rejects a date, lower the number. Dates less than 20 minutes ahead are treated as too soon.

## Troubleshooting

| Problem | What to do |
|---|---|
| "Open the Bulk schedule posts page" message | Bring that Meta tab to the front in the same window |
| "No post rows found" | Wait for the page to finish loading and set Meta to English |
| Posts stay on "Publish now" | Read the note on each post in the panel. Press Reload on the extension in `chrome://extensions` and reload the Meta page |
| "The page did not respond" | Reload the Meta page and try again |
| "Image not found" | Check the spelling and extension, then choose the folder again |
| Meta does not accept a date | Pick a closer date, or lower the scheduling limit and fill that post later |
| A row already has an image | Existing images are kept. Reload the Meta page to start a clean batch |
| Meta adds only some rows | Publish that batch, open a new bulk page and fill the remaining posts, which stay selected |

## Privacy and permissions

Your sheet and images are read on your computer. The extension has no server, account or tracking. Your content reaches Meta only when it is filled into your Business Suite page. Settings and filled history are saved in Chrome's local storage.

| Permission | Why it is needed |
|---|---|
| `sidePanel` | Shows the extension beside the Meta page |
| `scripting` | Fills the fields on the page |
| `storage` | Saves settings and filled history |
| `business.facebook.com` | Limits page access to Meta Business Suite |

## Limitations

* Meta Business Suite must be in English. Both `dd/mm` and `mm/dd` dates and 12 or 24 hour clocks are handled.
* Only `.xlsx` sheets are supported, and only the first sheet is read.
* Meta can change its page at any time. Page selectors are kept in `content/fill.js` for easy updates.

## For developers

Built with plain JavaScript and Manifest V3. There are no dependencies and no build step.

```
meta-bulk-filler/
├── manifest.json
├── background.js      Opens the side panel
├── panel/             Interface and Excel template
├── lib/               Excel reader, validation and selection logic
├── content/           Fills the Meta page
├── test/              Automated tests
└── screenshots/
```

Run the tests with Node.js:

```bash
node --test test/*.test.js
```

---

Meta Bulk Filler is an independent tool. It is not affiliated with or endorsed by Meta. Facebook, Instagram and Meta Business Suite are trademarks of Meta Platforms, Inc.

Screenshots show the extension with sample data.
