/**
 * Deterministic Sudoku Generator
 *
 * Generates valid sudoku puzzles with a given seed for reproducibility.
 * Perfect for automated testing and KDP puzzle book generation.
 */

export type SudokuGrid = number[][];
export type Difficulty = "easy" | "medium" | "hard";

export interface SudokuPuzzle {
  puzzle: SudokuGrid;
  solution: SudokuGrid;
  seed: number;
  difficulty: Difficulty;
}

/**
 * Simple seeded random number generator (LCG)
 * Same seed = same sequence of numbers
 */
class SeededRandom {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  next(): number {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }

  nextInt(max: number): number {
    return Math.floor(this.next() * max);
  }

  shuffle<T>(array: T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = this.nextInt(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
}

/**
 * Create an empty 9x9 grid
 */
function createEmptyGrid(): SudokuGrid {
  return Array.from({ length: 9 }, () => Array(9).fill(0));
}

/**
 * Copy a grid
 */
function copyGrid(grid: SudokuGrid): SudokuGrid {
  return grid.map(row => [...row]);
}

/**
 * Check if a number can be placed at position (row, col)
 */
function isValid(grid: SudokuGrid, row: number, col: number, num: number): boolean {
  // Check row
  for (let x = 0; x < 9; x++) {
    if (grid[row][x] === num) return false;
  }

  // Check column
  for (let x = 0; x < 9; x++) {
    if (grid[x][col] === num) return false;
  }

  // Check 3x3 box
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if (grid[boxRow + i][boxCol + j] === num) return false;
    }
  }

  return true;
}

/**
 * Solve sudoku using backtracking
 */
function solve(grid: SudokuGrid): boolean {
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      if (grid[row][col] === 0) {
        for (let num = 1; num <= 9; num++) {
          if (isValid(grid, row, col, num)) {
            grid[row][col] = num;
            if (solve(grid)) return true;
            grid[row][col] = 0;
          }
        }
        return false;
      }
    }
  }
  return true;
}

/**
 * Count solutions (with limit to avoid long execution)
 */
function countSolutions(grid: SudokuGrid, limit: number = 2): number {
  let count = 0;

  function backtrack(g: SudokuGrid): void {
    if (count >= limit) return;

    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        if (g[row][col] === 0) {
          for (let num = 1; num <= 9; num++) {
            if (isValid(g, row, col, num)) {
              g[row][col] = num;
              backtrack(g);
              g[row][col] = 0;
            }
          }
          return;
        }
      }
    }
    count++;
  }

  backtrack(copyGrid(grid));
  return count;
}

/**
 * Generate a complete valid sudoku grid
 */
function generateCompleteGrid(rng: SeededRandom): SudokuGrid {
  const grid = createEmptyGrid();

  // Fill diagonal 3x3 boxes first (they don't interfere with each other)
  for (let box = 0; box < 9; box += 3) {
    const nums = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    let idx = 0;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        grid[box + i][box + j] = nums[idx++];
      }
    }
  }

  // Solve the rest
  solve(grid);
  return grid;
}

/**
 * Remove numbers from complete grid to create puzzle
 */
function createPuzzle(
  solution: SudokuGrid,
  difficulty: Difficulty,
  rng: SeededRandom
): SudokuGrid {
  const puzzle = copyGrid(solution);

  // Difficulty determines how many cells to remove
  const cellsToRemove: Record<Difficulty, number> = {
    easy: 30,
    medium: 45,
    hard: 55
  };

  const targetRemovals = cellsToRemove[difficulty];

  // Create list of all cell positions
  const positions: Array<[number, number]> = [];
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 9; col++) {
      positions.push([row, col]);
    }
  }

  // Shuffle positions
  const shuffledPositions = rng.shuffle(positions);

  // Remove cells while maintaining unique solution
  let removed = 0;
  for (const [row, col] of shuffledPositions) {
    if (removed >= targetRemovals) break;

    const backup = puzzle[row][col];
    puzzle[row][col] = 0;

    // Check if puzzle still has unique solution
    const solutions = countSolutions(puzzle, 2);
    if (solutions !== 1) {
      // Restore cell if removing it creates multiple solutions
      puzzle[row][col] = backup;
    } else {
      removed++;
    }
  }

  return puzzle;
}

/**
 * Generate a deterministic sudoku puzzle
 *
 * @param seed - Seed for random number generation (same seed = same puzzle)
 * @param difficulty - Difficulty level (easy/medium/hard)
 * @returns Complete puzzle with solution
 *
 * @example
 * const puzzle1 = generateSudoku(12345, "medium");
 * const puzzle2 = generateSudoku(12345, "medium");
 * // puzzle1 and puzzle2 are identical
 */
export function generateSudoku(seed: number, difficulty: Difficulty = "medium"): SudokuPuzzle {
  const rng = new SeededRandom(seed);
  const solution = generateCompleteGrid(rng);
  const puzzle = createPuzzle(solution, difficulty, rng);

  return {
    puzzle,
    solution,
    seed,
    difficulty
  };
}

/**
 * Validate that a sudoku grid is correctly filled
 */
export function validateSolution(grid: SudokuGrid): boolean {
  // Check all rows
  for (let row = 0; row < 9; row++) {
    const seen = new Set<number>();
    for (let col = 0; col < 9; col++) {
      const num = grid[row][col];
      if (num < 1 || num > 9 || seen.has(num)) return false;
      seen.add(num);
    }
  }

  // Check all columns
  for (let col = 0; col < 9; col++) {
    const seen = new Set<number>();
    for (let row = 0; row < 9; row++) {
      const num = grid[row][col];
      if (seen.has(num)) return false;
      seen.add(num);
    }
  }

  // Check all 3x3 boxes
  for (let boxRow = 0; boxRow < 9; boxRow += 3) {
    for (let boxCol = 0; boxCol < 9; boxCol += 3) {
      const seen = new Set<number>();
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          const num = grid[boxRow + i][boxCol + j];
          if (seen.has(num)) return false;
          seen.add(num);
        }
      }
    }
  }

  return true;
}

/**
 * Format grid as string for display
 */
export function formatGrid(grid: SudokuGrid): string {
  let result = "";
  for (let row = 0; row < 9; row++) {
    if (row % 3 === 0 && row !== 0) {
      result += "------+-------+------\n";
    }
    for (let col = 0; col < 9; col++) {
      if (col % 3 === 0 && col !== 0) {
        result += "| ";
      }
      result += (grid[row][col] === 0 ? "." : grid[row][col]) + " ";
    }
    result += "\n";
  }
  return result;
}
