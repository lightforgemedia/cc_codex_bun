import { describe, test, expect } from "bun:test";
import {
  generateSudoku,
  validateSolution,
  formatGrid,
  type SudokuGrid
} from "../src/generator";

describe("Sudoku Generator", () => {
  test("generates a valid puzzle", () => {
    const puzzle = generateSudoku(12345, "medium");

    expect(puzzle.seed).toBe(12345);
    expect(puzzle.difficulty).toBe("medium");
    expect(puzzle.puzzle).toBeDefined();
    expect(puzzle.solution).toBeDefined();
    expect(puzzle.puzzle.length).toBe(9);
    expect(puzzle.solution.length).toBe(9);
  });

  test("solution is valid", () => {
    const puzzle = generateSudoku(12345, "medium");
    expect(validateSolution(puzzle.solution)).toBe(true);
  });

  test("puzzle has empty cells", () => {
    const puzzle = generateSudoku(12345, "medium");

    let emptyCount = 0;
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        if (puzzle.puzzle[row][col] === 0) {
          emptyCount++;
        }
      }
    }

    // Medium difficulty should have ~45 empty cells
    expect(emptyCount).toBeGreaterThan(30);
    expect(emptyCount).toBeLessThan(60);
  });

  test("same seed generates same puzzle", () => {
    const puzzle1 = generateSudoku(99999, "easy");
    const puzzle2 = generateSudoku(99999, "easy");

    // Compare puzzles
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        expect(puzzle1.puzzle[row][col]).toBe(puzzle2.puzzle[row][col]);
        expect(puzzle1.solution[row][col]).toBe(puzzle2.solution[row][col]);
      }
    }
  });

  test("different seeds generate different puzzles", () => {
    const puzzle1 = generateSudoku(11111, "medium");
    const puzzle2 = generateSudoku(22222, "medium");

    let differences = 0;
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        if (puzzle1.puzzle[row][col] !== puzzle2.puzzle[row][col]) {
          differences++;
        }
      }
    }

    // Should have significant differences
    expect(differences).toBeGreaterThan(10);
  });

  test("easy difficulty has fewer empty cells", () => {
    const easy = generateSudoku(12345, "easy");

    let emptyCount = 0;
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        if (easy.puzzle[row][col] === 0) emptyCount++;
      }
    }

    // Easy should have ~30 empty cells
    expect(emptyCount).toBeGreaterThan(20);
    expect(emptyCount).toBeLessThan(40);
  });

  test("hard difficulty has more empty cells", () => {
    const hard = generateSudoku(12345, "hard");

    let emptyCount = 0;
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        if (hard.puzzle[row][col] === 0) emptyCount++;
      }
    }

    // Hard should have ~55 empty cells
    expect(emptyCount).toBeGreaterThan(45);
    expect(emptyCount).toBeLessThan(65);
  });

  test("puzzle grid is subset of solution", () => {
    const puzzle = generateSudoku(12345, "medium");

    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        const puzzleCell = puzzle.puzzle[row][col];
        const solutionCell = puzzle.solution[row][col];

        // If puzzle has a number, it must match solution
        if (puzzleCell !== 0) {
          expect(puzzleCell).toBe(solutionCell);
        }

        // Solution must never be 0
        expect(solutionCell).toBeGreaterThan(0);
        expect(solutionCell).toBeLessThanOrEqual(9);
      }
    }
  });

  test("validateSolution rejects invalid grid", () => {
    // Create invalid grid (duplicate in row)
    const invalidGrid: SudokuGrid = [
      [1, 2, 3, 4, 5, 6, 7, 8, 9],
      [4, 5, 6, 7, 8, 9, 1, 2, 3],
      [7, 8, 9, 1, 2, 3, 4, 5, 6],
      [2, 3, 4, 5, 6, 7, 8, 9, 1],
      [5, 6, 7, 8, 9, 1, 2, 3, 4],
      [8, 9, 1, 2, 3, 4, 5, 6, 7],
      [3, 4, 5, 6, 7, 8, 9, 1, 2],
      [6, 7, 8, 9, 1, 2, 3, 4, 5],
      [9, 1, 2, 3, 4, 5, 6, 7, 8]
    ];

    // This is actually valid, let me create an actually invalid one
    const actuallyInvalid: SudokuGrid = [
      [1, 1, 3, 4, 5, 6, 7, 8, 9], // duplicate 1 in row
      [4, 5, 6, 7, 8, 9, 1, 2, 3],
      [7, 8, 9, 1, 2, 3, 4, 5, 6],
      [2, 3, 4, 5, 6, 7, 8, 9, 1],
      [5, 6, 7, 8, 9, 1, 2, 3, 4],
      [8, 9, 1, 2, 3, 4, 5, 6, 7],
      [3, 4, 5, 6, 7, 8, 9, 1, 2],
      [6, 7, 8, 9, 1, 2, 3, 4, 5],
      [9, 2, 2, 3, 4, 5, 6, 7, 8]
    ];

    expect(validateSolution(actuallyInvalid)).toBe(false);
  });

  test("formatGrid produces readable output", () => {
    const puzzle = generateSudoku(12345, "easy");
    const formatted = formatGrid(puzzle.puzzle);

    expect(formatted).toContain("|");
    expect(formatted).toContain(".");
    expect(formatted.split("\n").length).toBeGreaterThan(9);
  });

  test("generates multiple unique puzzles", () => {
    const puzzles = [
      generateSudoku(1, "medium"),
      generateSudoku(2, "medium"),
      generateSudoku(3, "medium"),
      generateSudoku(4, "medium"),
      generateSudoku(5, "medium")
    ];

    // All solutions should be valid
    for (const puzzle of puzzles) {
      expect(validateSolution(puzzle.solution)).toBe(true);
    }

    // All puzzles should be different
    for (let i = 0; i < puzzles.length; i++) {
      for (let j = i + 1; j < puzzles.length; j++) {
        let differences = 0;
        for (let row = 0; row < 9; row++) {
          for (let col = 0; col < 9; col++) {
            if (
              puzzles[i].puzzle[row][col] !== puzzles[j].puzzle[row][col]
            ) {
              differences++;
            }
          }
        }
        expect(differences).toBeGreaterThan(0);
      }
    }
  });
});
