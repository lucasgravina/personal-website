# My Recents

The **My Recents** button on About opens a window inside the desktop. It supports films, songs, and any other categories you want, with the same close, minimize, maximize, drag, and Escape behavior as the other windows.

## Updating favorites

Edit [recents.json](recents.json). Sections and picks appear in the order written, so put the most recent picks first. Only a section's `title` and `items`, and each item's `title`, are required. Optional fields:

- `detail`: artist, director, year, or another short credit.
- `note`: your thoughts in a sentence or two.
- `url`: a full HTTPS or HTTP link, such as Spotify, Letterboxd, or an article.

Replace an empty `items` list with your own picks using this shape (illustrative text only):

```json
[
  {
    "title": "Films",
    "items": [
      {
        "title": "Film title",
        "detail": "Director · year",
        "note": "What I liked about it.",
        "url": "https://example.com/film"
      }
    ]
  },
  {
    "title": "Songs",
    "items": [
      {
        "title": "Song title",
        "detail": "Artist",
        "url": "https://example.com/song"
      }
    ]
  },
  {
    "title": "Other finds",
    "items": []
  }
]
```

Add, remove, or rename sections in the same file. Empty sections show “Picks coming soon.” No favorites have been invented or prefilled.

Commit the JSON to the GitHub Pages branch to publish updates. You can also give your website assistant the titles, links, and notes to add. There is no visitor-facing editor; the public list is shared by everyone, not saved separately in each visitor's browser.

`recents.js` fetches the file the first time the window opens. Reload the page after changing published picks to get the latest list. Links allow only HTTP(S), and all titles and notes are rendered as text.
