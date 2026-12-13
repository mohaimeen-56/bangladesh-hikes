import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { buildProfilePath, ElevationProfile } from "../components/ElevationProfile";
import { DifficultyMark, SeatsBar, Stars } from "../components/Marks";
import { Topo } from "../components/Topo";

describe("ElevationProfile", () => {
  it("draws a line through every sample and labels the highest point", () => {
    render(<ElevationProfile profile={[100, 400, 986, 300]} days={2} title="Keokradong" />);
    expect(screen.getByRole("img", { name: /Highest point 986 m/ })).toBeInTheDocument();
    expect(screen.getByText("Day 1")).toBeInTheDocument();
    expect(screen.getByText("Day 2")).toBeInTheDocument();
  });

  it("puts the peak at the top of the chart", () => {
    const { line, peakIndex, max } = buildProfilePath([0, 50, 100, 20]);
    expect(max).toBe(100);
    expect(peakIndex).toBe(2);
    expect(line.split(" ")).toHaveLength(4);
  });

  it("renders nothing for a single point", () => {
    const { container } = render(<ElevationProfile profile={[5]} days={1} title="x" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("marks", () => {
  it("shows difficulty as text for screen readers", () => {
    render(<DifficultyMark level="hard" showLabel={false} />);
    expect(screen.getByText("Hard")).toHaveClass("sr-only");
  });

  it("announces the star rating", () => {
    render(<Stars value={4.5} />);
    expect(screen.getByRole("img", { name: "4.5 out of 5" })).toBeInTheDocument();
  });

  it("warns when seats run low", () => {
    const { container, rerender } = render(<SeatsBar left={2} total={14} />);
    expect(screen.getByText("2 of 14 seats left")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("seats-low");
    rerender(<SeatsBar left={0} total={14} />);
    expect(screen.getByText("Full")).toBeInTheDocument();
  });
});

describe("Topo", () => {
  it("draws the same contours for the same seed", () => {
    const a = render(<Topo seed={3} peaks={2} />).container.innerHTML;
    const b = render(<Topo seed={3} peaks={2} />).container.innerHTML;
    expect(a).toBe(b);
    expect(a.match(/<path/g)).toHaveLength(18);
  });
});
