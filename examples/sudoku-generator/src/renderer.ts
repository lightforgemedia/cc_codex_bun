/**
 * HTML Renderer for Sudoku Puzzles
 *
 * Generates KDP-compatible 6x9 inch pages at 72dpi with proper margins.
 */

import { type SudokuGrid, type SudokuPuzzle } from "./generator";

export interface RenderOptions {
  title?: string;
  showSolution?: boolean;
  pageNumber?: number;
}

/**
 * Render a sudoku puzzle as HTML for KDP print
 *
 * Page specs:
 * - Size: 6x9 inches (432x648px at 72dpi)
 * - Safe margins: ≥0.375 inches (27px) all sides
 * - Content area: 5.25x8.25 inches (378x594px)
 */
export function renderSudokuHTML(puzzle: SudokuPuzzle, options: RenderOptions = {}): string {
  const { title = "Sudoku Puzzle", showSolution = false, pageNumber } = options;
  const grid = showSolution ? puzzle.solution : puzzle.puzzle;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Arial', sans-serif;
      background: white;
    }

    /* KDP 6x9 inch page at 72dpi = 432x648px */
    .page {
      width: 432px;
      height: 648px;
      background: white;
      position: relative;
      page-break-after: always;
    }

    /* Safe margin ≥0.375in (27px) all sides */
    .content {
      position: absolute;
      top: 36px;
      left: 36px;
      right: 36px;
      bottom: 36px;
      width: 360px;
      height: 576px;
    }

    /* Header */
    .header {
      text-align: center;
      margin-bottom: 20px;
    }

    .header h1 {
      font-size: 24px;
      font-weight: bold;
      margin-bottom: 8px;
    }

    .header .difficulty {
      font-size: 14px;
      color: #666;
      text-transform: capitalize;
    }

    /* Sudoku grid container */
    .sudoku-container {
      display: flex;
      justify-content: center;
      align-items: center;
      margin-top: 40px;
    }

    /* Sudoku grid */
    .sudoku-grid {
      display: grid;
      grid-template-columns: repeat(9, 1fr);
      grid-template-rows: repeat(9, 1fr);
      width: 324px;
      height: 324px;
      border: 3px solid black;
      background: white;
    }

    /* Individual cells */
    .cell {
      width: 36px;
      height: 36px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      font-weight: bold;
      border: 1px solid #ccc;
      background: white;
    }

    /* Given numbers (darker) */
    .cell.given {
      color: black;
      font-weight: bold;
    }

    /* Empty cells */
    .cell.empty {
      background: #f9f9f9;
    }

    /* Solution numbers (lighter) */
    .cell.solution {
      color: #0066cc;
    }

    /* Thick borders for 3x3 boxes */
    .cell:nth-child(3n) {
      border-right: 2px solid black;
    }

    .cell:nth-child(n+19):nth-child(-n+27),
    .cell:nth-child(n+46):nth-child(-n+54) {
      border-bottom: 2px solid black;
    }

    /* Footer */
    .footer {
      position: absolute;
      bottom: 12px;
      left: 0;
      right: 0;
      text-align: center;
      font-size: 10px;
      color: #999;
    }

    /* Print styles */
    @media print {
      body {
        margin: 0;
        padding: 0;
      }

      .page {
        margin: 0;
        padding: 0;
        page-break-after: always;
      }
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="content">
      <div class="header">
        <h1>${title}</h1>
        <div class="difficulty">${puzzle.difficulty} • Puzzle #${puzzle.seed}</div>
      </div>

      <div class="sudoku-container">
        <div class="sudoku-grid">
          ${renderGrid(grid, puzzle.puzzle)}
        </div>
      </div>

      ${pageNumber ? `<div class="footer">Page ${pageNumber}</div>` : ""}
    </div>
  </div>
</body>
</html>`;
}

/**
 * Render the grid cells
 */
function renderGrid(displayGrid: SudokuGrid, originalPuzzle: SudokuGrid): string {
  let html = "";

  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      const value = displayGrid[row][col];
      const originalValue = originalPuzzle[row][col];

      let cellClass = "cell";
      let cellContent = "";

      if (value === 0) {
        cellClass += " empty";
        cellContent = "&nbsp;";
      } else if (originalValue !== 0) {
        // Given number from puzzle
        cellClass += " given";
        cellContent = value.toString();
      } else {
        // Solution number
        cellClass += " solution";
        cellContent = value.toString();
      }

      html += `<div class="${cellClass}">${cellContent}</div>`;
    }
  }

  return html;
}

/**
 * Render both puzzle and solution pages
 */
export function renderPuzzleBook(puzzles: SudokuPuzzle[]): string {
  let html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sudoku Puzzle Book</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: 'Arial', sans-serif;
      background: white;
    }

    .page {
      width: 432px;
      height: 648px;
      background: white;
      position: relative;
      page-break-after: always;
      margin: 0 auto 20px;
    }

    .content {
      position: absolute;
      top: 36px;
      left: 36px;
      right: 36px;
      bottom: 36px;
      width: 360px;
      height: 576px;
    }

    .header {
      text-align: center;
      margin-bottom: 20px;
    }

    .header h1 {
      font-size: 24px;
      font-weight: bold;
      margin-bottom: 8px;
    }

    .header .difficulty {
      font-size: 14px;
      color: #666;
      text-transform: capitalize;
    }

    .sudoku-container {
      display: flex;
      justify-content: center;
      align-items: flex-start;
      margin-top: 20px;
    }

    .sudoku-grid {
      display: grid;
      grid-template-columns: repeat(9, 1fr);
      grid-template-rows: repeat(9, 1fr);
      width: 324px;
      height: 324px;
      border: 2px solid black;
      background: white;
    }

    .cell {
      width: 36px;
      height: 36px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      font-weight: bold;
      border: 0.5px solid #999;
      background: white;
    }

    .cell.given {
      color: black;
      font-weight: bold;
    }

    .cell.empty {
      background: #f9f9f9;
    }

    .cell.solution {
      color: #0066cc;
    }

    .cell:nth-child(3n) {
      border-right: 2px solid black;
    }

    .cell:nth-child(n+19):nth-child(-n+27),
    .cell:nth-child(n+46):nth-child(-n+54) {
      border-bottom: 2px solid black;
    }

    .footer {
      position: absolute;
      bottom: 12px;
      left: 0;
      right: 0;
      text-align: center;
      font-size: 10px;
      color: #999;
    }

    @media print {
      body {
        margin: 0;
        padding: 0;
      }

      .page {
        margin: 0;
        padding: 0;
        page-break-after: always;
      }
    }
  </style>
</head>
<body>`;

  // Render each puzzle
  puzzles.forEach((puzzle, index) => {
    const pageNum = index * 2 + 1;

    // Puzzle page
    html += `
  <div class="page">
    <div class="content">
      <div class="header">
        <h1>Sudoku Puzzle ${index + 1}</h1>
        <div class="difficulty">${puzzle.difficulty} • Seed #${puzzle.seed}</div>
      </div>
      <div class="sudoku-container">
        <div class="sudoku-grid">
          ${renderGrid(puzzle.puzzle, puzzle.puzzle)}
        </div>
      </div>
      <div class="footer">Page ${pageNum}</div>
    </div>
  </div>`;

    // Solution page
    html += `
  <div class="page">
    <div class="content">
      <div class="header">
        <h1>Solution ${index + 1}</h1>
        <div class="difficulty">${puzzle.difficulty} • Seed #${puzzle.seed}</div>
      </div>
      <div class="sudoku-container">
        <div class="sudoku-grid">
          ${renderGrid(puzzle.solution, puzzle.puzzle)}
        </div>
      </div>
      <div class="footer">Page ${pageNum + 1}</div>
    </div>
  </div>`;
  });

  html += `
</body>
</html>`;

  return html;
}
