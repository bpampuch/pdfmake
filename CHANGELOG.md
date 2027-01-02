# Changelog

## Unreleased

- Switched QR code generation to `lean-qr`
- Updated pdfkit to 0.22.0
- Fixed bookmarks showing `[object Object]` for headings with styled text
- Fixed inline text references showing `[object Object]` when the referenced text contains styled spans
- Fixed an error and wrong column widths with an attachment in a table or an auto width column
- Fixed text `background` and `decoration` being drawn with the opacity of previously drawn content

## 0.3.17 - 2027-01-01

- Switched Node.js and browser builds to Rolldown
- Added a native Node.js ESM entry
- Updated linebreak to 2.2.0 for faster line breaking
- `download()` now uses native browser APIs available in all supported browsers, so FileSaver was removed
- SVG dimensions are now determined directly by `@pdfmake/svg-to-pdfkit`
- Improved performance for long texts
- Improved performance of text measurement
- Fixed cross-origin redirects for HTTP(S) resource downloads in Node.js so `Authorization` and `Cookie` are sent only to the original origin

  This fix addresses CVE-2026-155673, which affects server-side applications that send an `Authorization` or `Cookie` header when downloading resources. Applications that download resources without either header are unaffected.
- Fixed local resource validation in Node.js to reject unsupported source types when `setLocalAccessPolicy()` is configured
- Fixed underestimated canvas bounds for quadratic paths
- Fixed header and footer layout on auto-height pages
- Fixed clipped ellipses, polylines and paths on auto-height pages
- Fixed incorrect margins after a table inside a nested list or stack spans multiple pages
- Fixed extra height when a table row with a configured height moves to the next page
- Fixed fragmented clickable areas in multi-word external links
- Fixed table of contents sorting by title when headings contain styled text
- Fixed an error and extra row height when a row with a `rowSpan` contains an explicit page break in a table with `dontBreakRows`
- Fixed default borders drawn on cells covered by a `colSpan`/`rowSpan` cell whose `border` array leaves sides out
- Fixed unwanted top borders above `colSpan` cells in the first row of tables using `headerRows` or `dontBreakRows`
- Fixed rows overlapping a `rowSpan` cell that starts in a row kept with the header by `keepWithHeaderRows`
- Fixed virtual file system handling of filenames that match inherited properties such as `toString`, `constructor`, `hasOwnProperty` and `__proto__`
- Fixed repeated headers and continuation borders of nested tables ignoring enclosing cell padding after page breaks

## 0.3.16 - 2026-12-04

- Added `pdfmake.setUrlResourceConcurrency(concurrency)` to limit concurrent URL resource downloads per document (default: `5`)
- Added `pdfmake.registerUrlProtocol(protocol, handler)` to support custom URL protocols and replace existing protocol handlers; omitting the handler uses the default fetch downloader

	Example of registering the `blob` protocol with the default fetch downloader:

	```js
	pdfmake.registerUrlProtocol('blob');
	```

	Example of registering a custom `asset` protocol with a custom downloader:

	```js
	pdfmake.registerUrlProtocol('asset', async (url, headers, validateUrlAccessPolicy) => {

		// Fetch logoBytes using url and headers, eg:
 		// var logoBytes = await fs.readFile(filename);

		// Call validateUrlAccessPolicy(targetUrl) before following each redirect; it throws if access is denied.
		// Return the final URL after all redirects, or the original url if there were none.
		return { buffer: logoBytes, url: finalUrl };
	});
	```

	Usage in a document definition:

	```js
	pdfmake.createPdf({
		content: [{ image: 'logo' }],
		images: { logo: 'asset://logo' }
	});
	```

	The handler receives the URL, request headers and a `validateUrlAccessPolicy(url)` function, and returns the binary data and final URL. Call `validateUrlAccessPolicy(targetUrl)` before following each redirect; it throws if access is denied.

- Added `pdfmake.unregisterUrlProtocol(protocol)` to remove a URL protocol handler and clear its shared resource cache
- Added the `lineHeightMode` style property to control how `lineHeight` is applied:
	- `'fontHeight'` (default; previous behavior) - the line height is the font's natural height multiplied by `lineHeight`
	- `'css'` - the line height is `fontSize * lineHeight` and the text is vertically centered in the line box (half-leading), as in CSS
- Upgrade Unicode Line Breaking Algorithm (UAX #14) to Unicode 18.0.0 (updated linebreak to 2.1.0)
- Fixed double-counted horizontal margins when centering or right-aligning images, SVGs, QR codes and canvases
- Fixed canvas paths ignoring canvas positioning and alignment, and not reserving space for their drawn content
- Fixed list bullet and number markers not following the alignment of centered or right-aligned lists
- Fixed long text in full-width `colSpan` cells unnecessarily widening `auto` columns in tables with `*` columns
- Fixed line breaking across inline fragments and preserved explicit line breaks with `noWrap`
- Fixed PDF hyperlinks containing Unicode characters, including internationalized domain names
- Fixed pagination with `dontBreakRows` so rows connected by `rowSpan` stay together when they fit, and oversized groups retain their borders when split across pages
- Fixed subsequent sections using the wrong page size after an oversized unbreakable block failed to fit
- Fixed misplaced ordered list markers at page breaks
- Fixed ordered list markers being cut off at the first space when the `separator` contains spaces

## 0.3.15 - 2026-11-20

- Added the `unbreakableOverflow` option (`'allowBreak'` by default or `'error'`) and explicit errors for content that cannot fit below repeating headers

	Example:

	```js
	pdfmake.createPdf(docDefinition, { unbreakableOverflow: 'error' });
	```

	Omit the option or use `{ unbreakableOverflow: 'allowBreak' }` to allow oversized blocks to split across pages when possible.

- Reduced PDF size by deduplicating identical base64 and binary images
- Invalid or missing images embedded in SVG now throw an error instead of being silently skipped
- Replaced the unmaintained `svg-to-pdfkit` dependency and local patches with the maintained `@pdfmake/svg-to-pdfkit` fork
- Updated pdfkit to 0.21.0
- Updated linebreak to 2.0.0
- Fixed missing content in oversized unbreakable blocks, table rows and row spans by retrying layout with page breaks enabled (see option `unbreakableOverflow`)
- Fixed absolutely positioned content inside unbreakable blocks and table rows being shifted by the fragment's position
- Fixed incorrect table borders caused by page breaks in long backgrounds
- Fixed incorrect wrapping and missing absolutely positioned text inside unbreakable blocks and table rows
- Fixed incorrect vertical alignment of table cells after layout is recalculated by `pageBreakBefore`
- Fixed infinite layout loops and disappearing backgrounds when using `pageBreakBefore`
- Fixed backgrounds of nested table cells not being moved with the content of table cells with `verticalAlignment` set to `middle` or `bottom`
- Fixed supplementary Unicode characters being split into invalid UTF-16 surrogates with `wordBreak: 'break-all'` and when wrapping text wider than the available space
- Fixed CRLF line endings producing extra line breaks and pages with `wordBreak: 'break-all'`
- Fixed missing `characterSpacing` between inline fragments
- Fixed text lines fitting exactly within `maxHeight` being omitted and `maxHeight: 0` being treated as unlimited
- Fixed `beforeOdd`, `beforeEven`, `afterOdd` and `afterEven` page breaks selecting the opposite page parity
- Fixed reused table cells and SVG nodes retaining inherited fill styles and fonts from a previous context
- Fixed Buffer attachments in static document and section headers and footers causing PDF generation to fail
- Fixed reused canvas backgrounds accumulating coordinate offsets across pages and layout passes
- Fixed list indentation, container margins and available text width being lost across snaking columns and pages
- Fixed percentage column widths retaining sizes from a previous layout context in tables and columns
- Fixed repeated table headers keeping their original column position when snaking columns continue on a new page
- Fixed ancestor table headers being repeated inside nested snaking columns
- Fixed reused table cells changing the vertical alignment of an earlier occurrence
- Fixed vertical alignment of row spans and cells whose content or bottom margin crosses a page boundary
- Fixed unnecessary pages before oversized unbreakable content and incorrect cell fill order with QR or table backgrounds
- Fixed long backgrounds suppressing repeated table headers in the document body
- Fixed page breaks in absolutely or relatively positioned cell content creating false table borders
- Fixed oversized unbreakable children of absolutely or relatively positioned parents starting on the wrong page
- Fixed positioned content using its parent's snaking columns and changing the position of following content
- Fixed vertical table border colors depending on the total number of rows, using the opposite side of a row span, or losing the preceding row span's border color priority

## 0.3.14 - 2026-11-08

- Changed URL resource caching: downloaded fonts, images, attachments and embedded files are now stored per document by default instead of being automatically shared across documents

	Addresses CVE-2026-119743 in server-side applications that let untrusted users specify resource URLs, such as image URLs in the document definition's `images` dictionary.
- Added `pdfmake.setUrlResourceCaching(true | false)` to control caching of downloaded URL resources across documents (default: `false`). Per-URL `cache` values override this setting.

	To restore the behavior of previous versions, call `pdfmake.setUrlResourceCaching(true)` before generating documents.

	```js
	pdfmake.setUrlResourceCaching(true);

	pdfmake.createPdf({
		content: [{ image: 'logo' }],
		images: {
			logo: {
				url: 'https://example.com/logo.png',
				cache: false // Override the default for new downloads.
			}
		}
	});
	```

	These options control cache writes. Existing shared entries remain available regardless of `cache`. Shared entries are keyed by URL only, without request headers. `setUrlAccessPolicy()` applies to network downloads, not cache reads.
- Added `pdfmake.clearUrlResourceCache()` to remove URL resource cache.
- Added support for binary font definitions and image dictionary entries using `Buffer`, `Uint8Array` or `ArrayBuffer`
- Update Roboto font (version 3.016)
- Improved performance for large documents when using `pageBreakBefore`
- Fixed reversed ordered lists starting at a too high number when they contain nested lists
- Fixed canvas polylines being shifted and affecting column widths when layout is recalculated by `pageBreakBefore`
- Fixed canvas polylines in repeated table headers shifting across pages due to shared points
- Fixed infinite loops when using `pageBreakBefore` with headers or footers
- Fixed oversized table borders after layout is recalculated by `pageBreakBefore`
- Fixed incorrect node positions reported to `pageBreakBefore` after unbreakable blocks or table rows move to another page
- Fixed extra spacing between inline fragments in justified text
- Fixed repeated nested table headers appearing outside the parent table's borders and background fills on subsequent pages
- Fixed list markers being misplaced on subsequent pages when using text backgrounds
- Fixed invalid page height in temporary contexts used for unbreakable blocks and table rows
- Fixed `background` of trimmed leading whitespace being drawn to the left of the text, into the page margin or outside the table cell
- Fixed file attachment annotations disappearing inside unbreakable blocks and table rows
- Fixed the first word of justified text being shifted right when the line starts with whitespace
- Fixed svg-to-pdfkit - Fixed excessive memory usage and stack overflows caused by nested SVG `<use>` references by limiting expansion size and depth
- Fixed SVG font loading from VFS and TrueType collections
- Fixed SVG fonts bypassing `setLocalAccessPolicy`

## 0.3.13 - 2026-10-25

- Added horizontal table alignment via `tableAlignment`: `left` (default), `center`, or `right`
- Fixed PDF stream errors not rejecting promises returned by `getBuffer()`, `getBase64()` and `getDataUrl()`
- Fixed `getStream()` returning an already consumed stream; subsequent stream access now rejects
- Fixed `write()` hanging or failing after `getBuffer()`, `getBase64()` or `getDataUrl()` by reusing buffered PDF data
- Fixed attachments loaded from the virtual file system (including downloaded URL attachments) failing with "No src specified"
- Fixed sections with automatic page height sharing the first section's height and clipping content in subsequent sections
- Fixed vertical alignment of row-spanned table header cells when the table starts on a subsequent page
- Fixed text decoration positioning and automatic thickness for mixed font sizes depending on the order of text fragments
- Fixed adjacent text fragments with different `decorationThickness` values being rendered with the same decoration thickness
- Fixed wavy text decoration clipping height incorrectly depending on the vertical position on the page
- Fixed reversed paint order of table cell background fills in unbreakable blocks, which caused outer table fills to cover nested table fills
- Fixed percentage table column widths using incorrect padding and border widths when mixed with `auto` or star-sized columns
- Fixed `TypeError: Invalid base URL` when loading the browser build in React Native

## 0.3.12 - 2026-10-17

- **Reduced browser bundle size by over 20%**
- Updated pdfkit to 0.20.2
- Fixed `setLocalAccessPolicy` being bypassed for local images embedded in SVG

## 0.3.11 - 2026-06-12

- Updated pdfkit to 0.19.1 (fixed RGB JPEG embedded as DeviceGray, bug introduced in 0.19.0)

## 0.3.10 - 2026-06-07

- Updated pdfkit to 0.19.0

## 0.3.9 - 2026-05-23

- Fixed table rowSpan cell height in last column

## 0.3.8 - 2026-05-06

- Added server-side method `setLocalAccessPolicy()` for defining a custom access policy for local file

	Example:
	```js
	pdfmake.setLocalAccessPolicy((path) => {
		// check allowed local file path
		return path.startsWith("fonts/");
	});
	```
- Improved URL Access Policy (`setUrlAccessPolicy` method); URLs are now validated even before each redirection in Node.js and after final redirection in browser (browsers do not support validation before redirection)
- Fixed extra blank page when using headerRows, dontBreakRows and cell pageBreak together
- Fixed rendering of an invalid color name - previously it used the last valid color; now it defaults to black
- Fixed dontBreakRows rowSpan ending offset across pages

## 0.3.7 - 2026-03-17

- Updated pdfkit to 0.18.0

## 0.3.6 - 2026-03-10

- Added `setUrlAccessPolicy()` for defining a custom access policy for external URLs before download
	(addresses a potential server vulnerability **CVE-2026-26801**)

	Example:
	```js
	pdfmake.setUrlAccessPolicy((url) => {
		// check allowed domain
		return url.startsWith("https://example.com/");
	});
	```
	For details see [documentation](https://pdfmake.github.io/docs/0.3/getting-started/server-side/methods/#url-access-policy)
- Added validation for image height and width values

## 0.3.5 - 2026-02-22

- Added `snakingColumns` property for columns to enable newspaper-like column flow
- Added outlines / bookmarks for `text` node
	- `outline` - set to `true` for add to bookmarks
	- `outlineText` (optional) - set custom bookmark text, otherwise text from node
	- `outlineExpanded` (optional) - set to `true` for expanded/opened bookmark
	- `outlineParentId` (optional) - parent bookmark `id`
- Added property `outlines` for ToC, which adds all items to outlines / bookmarks (any existing outline settings on texts are respected)

## 0.3.4 - 2026-02-13

- Added vertical alignment for table cells via `verticalAlignment` property, values: `top` (default), `middle`, `bottom`
- Fixed margin inheritance when styles are extended multiple times

## 0.3.3 - 2026-01-18

- Added properties for ToC:
	- `hideEmpty` - set to `true` if you can hide an empty ToC
	- `sortBy` - `'page'` (default) or `'title'`
	- `sortLocale` - custom locale to sort by property `sortBy`
- Added property `decorationThickness` for `text` to set width of the decoration line
- Added inherited/extends styles, use property `extends` in style with style name or array of string with style names
- Fixed margin override with 0 value
- Fixed margin override from multiple styles
- Fixed text decoration for superscript and subscript
- Fixed svg-to-pdfkit - TypeError: t.classList.contains is not a function

## 0.3.2 - 2026-01-11

- Fixed non-working `open()` and `print()` methods in browser
- Added SVG validation: width and height must be specified (in SVG string/element or `svg` node)
- Added support for image scaling with only `height` defined
- Added custom `markerColor` for each item of `ul` and `ol`

## 0.3.1 - 2026-01-07

- Added auto page height for multiple pages (for `section` or after custom page break)
- Added type validation for parameters in method `createPdf`
- Added support `SVGElement` object for `svg` node (`SVGElement` object is available only in browser)
- Updated svg-to-pdfkit library to the latest GitHub master commit
- Fixed a bug in the write method where it did not wait for the file write operation to complete
- Fixed SVG loading
- Fixed rendering SVG without viewBox

## 0.3.0 - 2026-01-01

- Reverted to the original `pdfkit` package, moving away from `@foliojs-fork`
- Drop support Internet Explorer 11 (Microsoft will not support from 2022)
- Minimal supported version Node.js 20 LTS
- Port code base to ES6+
- Unify interface for node and browser **(breaking change)**
- All methods return promise instead of using callback **(breaking change)**
- Change including virtual font storage in client-side **(breaking change)**
- Change parameters of `pageBreakBefore` function **(breaking change)**
- Support for loading font files and images via URL addresses (https:// or http:// protocol) in Node.js (client and server side now)
- Used fetch API for downloading fonts and images
- Attachments embedding
- Added `section` node
