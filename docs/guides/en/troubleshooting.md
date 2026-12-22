---
title: Troubleshooting & FAQ
description: Fix connection issues, understand local search, back up your data and report problems.
---

## A mailbox won't connect or stopped syncing

If an account shows a red exclamation mark, open **Accounts** in the sidebar, pick the mailbox and click **Verify connection** at the bottom. UnificaMail will show which step failed. Common causes:

1. **Expired app password or code**: changing your webmail password on Gmail or iCloud revokes old app passwords. Generate a new one and update it in UnificaMail.
2. **Client access not enabled**: providers like Yahoo and Yandex require turning on client access in webmail settings; work mailboxes (Microsoft 365, Google Workspace) may require administrator approval.
3. **Network or proxy issue**: if the account uses a proxy, make sure the proxy is reachable. UnificaMail never falls back to a direct connection when a proxy fails.
4. **Server certificate can't be verified**: common with company mail servers whose certificate names another address or is self-signed. Click **View certificate** in the result and, once you're sure, trust it for this account only. See [Add an account](/en/docs/add-account/).

## Why can't I find very old emails in search?

To keep UnificaMail fast and light on disk space, each folder's first sync downloads the most recent **30 days** of mail, and search only checks **content already stored on this computer** (unopened older bodies and text inside attachments are not searched). For older archives, check your provider's webmail.

## A sent email says "uncertain outcome"

This means the network dropped at a critical moment and UnificaMail cannot tell whether the server accepted the message. To avoid sending a duplicate, UnificaMail will not retry automatically. Check with the recipient or your provider's webmail Sent folder first, then retry manually from the **Outbox** if needed.

## Why does my whole Windows PC's internet slow down while UnificaMail runs in the background?

UnificaMail uses almost no bandwidth in the background and never changes your system network or proxy settings. If browsers, downloads and other apps across Windows are capped to a crawl (for example around 1 MB/s) whenever UnificaMail is open or minimized to the tray—and return to full speed as soon as you quit—a pre-installed "game network booster" utility is likely mistaking UnificaMail's hardware-accelerated window for a running game and throttling all other traffic on your PC (common with Network Boost in Lenovo Vantage or Legion Space, ASUS GameFirst, HP OMEN Gaming Hub, MSI LAN Manager, and Intel Killer Intelligence Center).

Either of the following fixes it:

1. **Turn off game network prioritization (recommended)**: open your laptop or motherboard control center and turn off Network Boost / game traffic prioritization, or remove UnificaMail from its boosted list. This also prevents throttling and unnecessary discrete GPU wakeups while the main window is open.
2. **Turn on Background power saving in UnificaMail**: enable **Background power saving** under **Settings → General** (see [Appearance, notifications & shortcuts](/en/docs/settings/)). Closing the main window into the background then releases the interface memory and graphics resources so booster tools no longer misclassify it, while new-mail alerts and external AI tool connections keep working.

## After an update, launching from a shortcut says local data is incompatible

If you previously installed UnificaMail to a custom folder, a cross-version update may have left two copies of the program on disk (for example, the older copy in your custom folder and the newer copy in the default `%LOCALAPPDATA%\UnificaMail` folder). Opening an older shortcut then runs the older binary against local data that was already upgraded by the newer version.

Your local mail data (in `%APPDATA%\UnificaMail`) is intact. Either of the following fixes it:

1. **Keep using your custom folder (recommended)**: download and run the latest UnificaMail installer manually, select the folder you want to keep, and remove the redundant copy from the other folder.
2. **Use the newer copy in the default folder**: update your desktop or Start menu shortcut target to `%LOCALAPPDATA%\UnificaMail\unificamail-desktop.exe` (and remove the old program files from the older folder).

## Where is my data stored? How do I back it up?

UnificaMail updates your local data automatically after an upgrade, and older versions may not open data prepared by a newer version. To keep a rollback copy before upgrading:

1. **Quit UnificaMail completely** first (don't just close the window into the background).
2. Copy the entire data folder (not just a single database file):

| System | Default data folder |
| --- | --- |
| macOS | `~/Library/Application Support/UnificaMail` |
| Windows | `%APPDATA%\UnificaMail` |
| Linux | `~/.local/share/UnificaMail` (or `UnificaMail` inside `XDG_DATA_HOME`) |

:::note
Passwords and authorization codes live in your operating system's password store, so copying this folder does not copy credentials. It is intended for rolling back on the same computer rather than migrating to another machine.
:::

## How to report a problem

Open **Settings → About** for direct links to [GitHub Issues](https://github.com/marcosdemori/UnificaMail/issues). When reporting a problem, please include:

- your UnificaMail version and operating system;
- which mail or AI provider you are using;
- what you did and what happened.

If diagnostic logs are helpful, open **Settings → App → Diagnostic logs** (or use the entry on the **About** page) to see the latest errors, then click **Export diagnostic logs**, choose a location and attach the resulting file to your report. The file is named like `unificamail-diagnostics-20261216-211500.jsonl` and contains only diagnostic fields such as time, version, fixed error codes, an anonymous account ID and where an error happened — no passwords, email addresses or message contents. Records older than 30 days are removed automatically. You can also inspect `diagnostics.jsonl` in the `logs/` subfolder of your data directory directly.

:::caution
Never post passwords, authorization codes, real mail content or personal email addresses in public issues. To report a security vulnerability, use the repository's private security channel.
:::
