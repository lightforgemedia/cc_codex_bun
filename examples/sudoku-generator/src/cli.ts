#!/usr/bin/env bun

/**
 * CLI for generating sudoku puzzles
 */

import { generateSudoku, type Difficulty } from "./generator";
import { renderSudokuHTML, renderPuzzleBook } from "./renderer";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

function printUsage() {
  console.log(`
Usage: bun src/cli.ts [command] [options]

Commands:
  single <seed> [difficulty] [output]
    Generate a single puzzle

  book <count> [difficulty] [output]
    Generate a puzzle book with multiple puzzles

Options:
  seed         - Number for deterministic generation
  difficulty   - easy | medium | hard (default: medium)
  output       - Output HTML file path (default: output.html)

Examples:
  bun src/cli.ts single 12345 medium puzzle.html
  bun src/cli.ts book 10 easy book.html
`);
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === "help" || args[0] === "--help") {
    printUsage();
    process.exit(0);
  }

  const command = args[0];

  if (command === "single") {
    const seed = parseInt(args[1]);
    const difficulty = (args[2] as Difficulty) || "medium";
    const output = args[3] || "output.html";

    if (isNaN(seed)) {
      console.error("Error: Seed must be a number");
      process.exit(1);
    }

    console.log(`Generating sudoku puzzle...`);
    console.log(`  Seed: ${seed}`);
    console.log(`  Difficulty: ${difficulty}`);

    const puzzle = generateSudoku(seed, difficulty);
    const html = renderSudokuHTML(puzzle, {
      title: "Sudoku Puzzle",
      showSolution: false
    });

    writeFileSync(output, html, "utf-8");
    console.log(`✓ Puzzle written to: ${output}`);
  } else if (command === "book") {
    const count = parseInt(args[1]);
    const difficulty = (args[2] as Difficulty) || "medium";
    const output = args[3] || "book.html";

    if (isNaN(count) || count < 1) {
      console.error("Error: Count must be a positive number");
      process.exit(1);
    }

    console.log(`Generating puzzle book...`);
    console.log(`  Puzzles: ${count}`);
    console.log(`  Difficulty: ${difficulty}`);

    const puzzles = [];
    for (let i = 0; i < count; i++) {
      const seed = 1000 + i;
      puzzles.push(generateSudoku(seed, difficulty));
    }

    const html = renderPuzzleBook(puzzles);
    writeFileSync(output, html, "utf-8");
    console.log(`✓ Book written to: ${output}`);
  } else {
    console.error(`Error: Unknown command "${command}"`);
    printUsage();
    process.exit(1);
  }
}

main().catch(error => {
  console.error("Error:", error);
  process.exit(1);
});
