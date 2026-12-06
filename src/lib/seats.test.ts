import { describe, expect, it } from "vitest";
import { allocateSeats } from "./seats";

describe("allocateSeats", () => {
  it("allocates all seats by largest remainder", () => {
    expect(allocateSeats([4, 3, 2])).toEqual([45, 33, 22]);
  });

  it("uses the input order to break exact ties", () => {
    expect(allocateSeats([1, 1, 1])).toEqual([34, 33, 33]);
  });

  it("leaves all lists with zero seats when their weights are all zero", () => {
    expect(allocateSeats([0, 0, 0])).toEqual([0, 0, 0]);
  });
});
