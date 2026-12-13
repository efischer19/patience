import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { freecell } from "../src/core/freecell.js";
import { klondike } from "../src/core/klondike.js";
import { spider } from "../src/core/spider.js";
import { describeStuckMessage, isStuck } from "../src/core/stuck.js";
import { type TableState, emptyTable } from "../src/core/table.js";
import { cs } from "./helpers.js";

function klondikeState(parts: Partial<TableState>): TableState {
  return {
    ...emptyTable("klondike", 1, { cells: 0, foundations: 4, tableau: 7 }, { drawCount: 1 }),
    ...parts,
  };
}

function freecellState(parts: Partial<TableState>): TableState {
  return {
    ...emptyTable("freecell", 1, { cells: 4, foundations: 4, tableau: 8 }),
    ...parts,
  };
}

function spiderState(parts: Partial<TableState>): TableState {
  return {
    ...emptyTable("spider", 1, { cells: 0, foundations: 8, tableau: 10 }, { suits: 4 }),
    ...parts,
  };
}

describe("isStuck", () => {
  it("reports false on normal playable deals across all variants", () => {
    assert.equal(isStuck(klondike.deal(42)), false);
    assert.equal(isStuck(freecell.deal(77)), false);
    assert.equal(isStuck(spider.deal(9, { suits: 4 })), false);
  });

  it("detects Klondike deadlock even when stock/waste can still be recycled endlessly", () => {
    // Stock/waste only hold black 9s and red 9s; tableau tops are all 5s and 2s with face-down cards underneath.
    const state = klondikeState({
      stock: cs("S9- C9- H9-"),
      waste: cs("D9"),
      tableau: [cs("S3- H5"), cs("C3- D5"), cs("H3- S5"), cs("D3- C5"), cs("S4- H2"), cs("C4- D2"), cs("H4- S2")],
    });
    assert.equal(isStuck(state), true);
  });

  it("ignores King-to-empty-column and harmless ping-pong when detecting Klondike deadlock", () => {
    // K♠ sits alone in column 0 with column 6 empty (symmetry!), and H5 can ping-pong between S6 and C6,
    // while no card can play from stock/waste, flip a face-down card, or reach a foundation.
    const state = klondikeState({
      stock: cs("D10- H10-"),
      waste: [],
      tableau: [cs("S13"), cs("H2- S6 H5"), cs("D2- C6"), cs("C2- H8"), cs("S3- D8"), cs("H3- S8"), []],
    });
    assert.equal(isStuck(state), true);
  });

  it("returns false in Klondike when a playable card is buried in the stock cycle", () => {
    // H5 sits at the bottom of stock (reached only after drawing through) and plays onto S6.
    const state = klondikeState({
      stock: cs("H5- D10- H10-"),
      waste: [],
      tableau: [cs("H2- S6"), cs("D2- C8"), cs("C2- H8"), cs("S3- D8"), cs("H3- S8"), cs("D3- C9"), cs("C3- H9")],
    });
    assert.equal(isStuck(state), false);
  });

  it("returns false in Klondike when a 2-step tableau move unlocks a waste play", () => {
    // Moving H5 from S6 onto C6 uncovers S6, allowing D5 from waste to play onto S6.
    const state = klondikeState({
      stock: [],
      waste: cs("D5"),
      tableau: [cs("H2- S6 H5"), cs("D2- C6"), cs("C2- H8"), cs("S3- D8"), cs("H3- S8"), cs("D3- C9"), cs("C3- H9")],
    });
    assert.equal(isStuck(state), false);
  });

  it("returns false in Klondike when pulling a card off a foundation unlocks a face-down flip", () => {
    // Pulling H5 off foundation onto S6 lets S4 move from col 1 onto H5, flipping the face-down card under S4.
    const state = klondikeState({
      foundations: [cs("H1 H2 H3 H4 H5"), [], [], []],
      tableau: [cs("D9- S6"), cs("C9- S4"), cs("S9- H9"), cs("H10- D10"), cs("C10- S10"), cs("D11- H11"), cs("C11- S11")],
    });
    assert.equal(isStuck(state), false);
  });

  it("returns false when already won or auto-completable", () => {
    const won = klondikeState({
      foundations: [
        cs("S1 S2 S3 S4 S5 S6 S7 S8 S9 S10 S11 S12 S13"),
        cs("H1 H2 H3 H4 H5 H6 H7 H8 H9 H10 H11 H12 H13"),
        cs("D1 D2 D3 D4 D5 D6 D7 D8 D9 D10 D11 D12 D13"),
        cs("C1 C2 C3 C4 C5 C6 C7 C8 C9 C10 C11 C12 C13"),
      ],
    });
    assert.equal(isStuck(won), false);

    const autoComp = klondikeState({
      foundations: [cs("S1"), [], [], []],
      tableau: [cs("S2"), [], [], [], [], [], []],
    });
    assert.equal(isStuck(autoComp), false);
  });

  it("detects FreeCell deadlock when cells and columns are full and nothing fits", () => {
    const state = freecellState({
      cells: [cs("S9"), cs("H9"), cs("D9"), cs("C9")],
      tableau: [
        cs("S2 S5"),
        cs("H2 H5"),
        cs("D2 D5"),
        cs("C2 C5"),
        cs("S3 S7"),
        cs("H3 H7"),
        cs("D3 D7"),
        cs("C3 C7"),
      ],
    });
    assert.equal(isStuck(state), true);
  });

  it("returns false in FreeCell when a column can be cleared to open space", () => {
    // S6 can move onto H7, emptying column 0 -> progress!
    const state = freecellState({
      cells: [cs("S9"), cs("H9"), cs("D9"), cs("C9")],
      tableau: [
        cs("S6"),
        cs("H2 H7"),
        cs("D2 D5"),
        cs("C2 C5"),
        cs("S3 S8"),
        cs("H3 H8"),
        cs("D3 D8"),
        cs("C3 C8"),
      ],
    });
    assert.equal(isStuck(state), false);
  });

  it("detects Spider deadlock when stock is empty and no moves can advance", () => {
    const state = spiderState({
      stock: [],
      tableau: [cs("S3"), cs("H3"), cs("D3"), cs("C3"), cs("S6"), cs("H6"), cs("D6"), cs("C6"), cs("S9"), cs("H9")],
    });
    assert.equal(isStuck(state), true);
  });

  it("detects Spider deadlock when stock remains but fewer than 10 cards are on the board", () => {
    // 7 runs already completed; 10 cards in stock, only 3 single cards on tableau -> cannot fill all 10 columns to deal.
    const state = spiderState({
      stock: cs("S1- S2- S3- S4- S5- S6- S7- S8- S9- S10-"),
      tableau: [cs("H4"), cs("D7"), cs("C10"), [], [], [], [], [], [], []],
    });
    assert.equal(isStuck(state), true);
  });

  it("returns false in Spider when moving a card into an empty column unlocks dealing a row", () => {
    const state = spiderState({
      stock: cs("S1- S2- S3- S4- S5- S6- S7- S8- S9- S10-"),
      tableau: [cs("H4 S8"), cs("H3"), cs("D3"), cs("C3"), cs("S6"), cs("H6"), cs("D6"), cs("C6"), cs("S9"), []],
    });
    assert.equal(isStuck(state), false);
  });

  it("formats stuck message with and without undo", () => {
    assert.match(describeStuckMessage(true), /undo/i);
    assert.doesNotMatch(describeStuckMessage(false), /undo/i);
  });
});
