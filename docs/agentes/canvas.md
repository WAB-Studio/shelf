# Canvas

Read it when the user asks for a drawing. Screens are built straight from their app's `DESIGN.md` (`AGENTS.md` §
Modules); a canvas is never a step before code. When a board and its `DESIGN.md` disagree, the file wins.

## The canvases

- HomeFund: «HomeFund», https://claude.ai/artifact/UJsx2ugZgNoRFWMvNGmooj
- WordBook: «Diccionario de lectura», https://claude.ai/artifact/K9acY69gRz13JPtAn7GWwz
- Portal: «Shelf», https://claude.ai/artifact/RqkVpe5eP47Qu4S9YbC3GZ
- Add a new canvas's URL here when it is created. Update a canvas in place; never publish a second one for an app.

## Drawing

- Draw the states the screen really has (empty, loading, failed, full), one board per state, on the app's primary
  face. Add a second face only where the layout, a control or the order changes, never for colours alone.
- Group pages by area of the app, light and dark side by side. Move a superseded board to the «Archivo» page.
- A canvas holds 512 files, the editor's own ~21 included: count before adding boards.

## Reading

- Read a canvas from the main session, never from a subagent: it comes back as one 2.7 MB page.
- Grep the saved file for `\.dc\.html` to get the board names.
- Escape `</script` when you rebuild a canvas page. `JSON.stringify` does not, and the truncated page looks empty.
- Paste a board's words and structure into a dispatch; the worker never opens the canvas.
