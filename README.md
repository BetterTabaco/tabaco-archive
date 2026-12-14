# tabaco-archive

An open, unofficial archive of the **Tabaco City (Albay) government website**,
[tabacocity.com.ph](https://tabacocity.com.ph/), and of the **budget and audit documents**
[BetterTabaco.org](https://bettertabaco.org) cites. If a page or document disappears, a copy is
still here or in the Internet Archive.

**Not official.** This is a volunteer copy, not the City Government's. Every file names its original
address and date. For official notices and transactions, use the city's own website.

## What is in it

| Folder or file                                                                               | What                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `site/pages`, `site/posts`, `site/tabaco_advisory`, `site/tabaco_office`, `site/tco_program` | The text of every public page, news post, advisory, office and program on the city site, one Markdown file each, with its title, link and dates. `index.tsv` in each folder lists them. Saved daily, so the Git history shows every change. |
| `site/media.tsv`                                                                             | Every file the city has uploaded (PDFs, images, videos): date, type, title and address.                                                                                                                                                     |
| `wayback/ARCHIVED.tsv`                                                                       | **What is saved in the Wayback Machine:** each address, the date saved and the snapshot link.                                                                                                                                               |
| `wayback/urls-0-budget.txt`                                                                  | Budget and audit documents BetterTabaco.org cites: DBM's local government tables (BESF), budget circulars, COA's audit reports.                                                                                                             |
| `wayback/urls-0-new.txt`                                                                     | Pages, posts and documents found by the daily snapshot that weren't in the first lists.                                                                                                                                                     |
| `wayback/urls-1-pages-docs.txt`                                                              | All city pages, plus documents that aren't procurement (executive orders, Citizen's Charter, forms).                                                                                                                                        |
| `wayback/urls-2-procurement-linked.txt`                                                      | Procurement PDFs linked from BetterTabaco.org's procurement index.                                                                                                                                                                          |
| `wayback/urls-3-procurement-other.txt`                                                       | Other procurement PDFs (purchase requests and orders, contracts, bidding documents).                                                                                                                                                        |
| `wayback/state.tsv`                                                                          | The log of every submission (used to resume).                                                                                                                                                                                               |

Advisories are often posted as images, so their text files may be empty; the Wayback copy keeps the image.

## How it runs

Two GitHub Actions, free on a public repository; nothing runs on anyone's computer:

- **`snapshot`** (daily, 07:23 UTC+8): reads the city site's public WordPress API, saves the text,
  marks items the city removed (`removed:` in the file), and queues new ones for the Wayback Machine.
- **`wayback`** (every 2 hours): submits the next batch to the Wayback Machine's Save Page Now, about
  100 minutes of work, then commits the progress. A link that fails 3 times is skipped.

Run them by hand from the **Actions** tab, or locally (Node 18+, no dependencies):

```sh
node scripts/snapshot.mjs
node scripts/wayback.mjs --minutes 30
node scripts/wayback.mjs --report
```

## Rules

- **Public documents only.** Everything comes from the city's public website or public national
  agency sites. Works of the Philippine government have no copyright (Republic Act 8293, Sec. 176).
- **Personal data stays out.** Bidders' sworn statements and affidavits are never submitted.
  If a file here holds personal information that shouldn't be public,
  [open an issue](../../issues) and we will remove it.
- **No changes to content.** Text is converted from HTML as is, without editing.

## Use it for your own town

The scripts work for any LGU site built on WordPress: change `API` in `scripts/snapshot.mjs`, replace
the `wayback/urls-*.txt` lists, and enable Actions on your fork.

## License

Code: MIT (see `LICENSE`). Archived content belongs to its original publishers; see Rules.

Part of [BetterTabaco.org](https://bettertabaco.org) ·
[source](https://github.com/BetterTabaco/bettertabaco.org)
