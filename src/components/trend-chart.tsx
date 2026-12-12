"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { LineChart, type LineSeriesOption } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  type GridComponentOption,
  type TooltipComponentOption,
} from "echarts/components";
import {
  graphic,
  init,
  use as registerCharts,
  type ComposeOption,
} from "echarts/core";
import { LabelLayout } from "echarts/features";
import { CanvasRenderer } from "echarts/renderers";
import type { PollDateRange } from "@/lib/party-polling";
import { getDefaultTheme, getTheme, subscribeToTheme } from "@/lib/theme";

registerCharts([
  LineChart,
  GridComponent,
  TooltipComponent,
  LabelLayout,
  CanvasRenderer,
]);

type Props = {
  locale: string;
  points: { date: string; shares: (number | null)[] }[];
  names: string[];
  colors: string[];
  range?: PollDateRange;
  connectNulls?: boolean;
  variant?: "comparison";
};

type ChartOption = ComposeOption<
  LineSeriesOption | GridComponentOption | TooltipComponentOption
>;

function colorOnLight(color: string, intensity = 0.64) {
  if (!/^#[a-f\d]{6}$/i.test(color)) return color;
  const channels = [1, 3, 5].map((index) =>
    Math.round(Number.parseInt(color.slice(index, index + 2), 16) * intensity)
      .toString(16)
      .padStart(2, "0"),
  );
  return `#${channels.join("")}`;
}

export default function TrendChart({
  points,
  names,
  colors,
  locale,
  range,
  connectNulls = false,
  variant,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const light =
    useSyncExternalStore(subscribeToTheme, getTheme, getDefaultTheme) ===
    "light";

  useEffect(() => {
    const element = container.current;
    if (!element) return;

    const chart = init(element, undefined, { renderer: "canvas" });
    const dateFormat = new Intl.DateTimeFormat(locale, {
      day: range ? undefined : "numeric",
      month: "short",
      timeZone: "UTC",
    });
    const comparison = variant === "comparison";
    const valueFormat = new Intl.NumberFormat(locale, {
      minimumFractionDigits: comparison ? 1 : 0,
      maximumFractionDigits: 1,
    });
    const axisLabelColor = light
      ? "#4c6274"
      : comparison
        ? "#9baec3"
        : "#bccddd";
    const seriesColors = light
      ? colors.map((color) => colorOnLight(color))
      : colors;
    const markerBackground = light ? "#fff" : "#101d2d";
    const values = points.flatMap(({ shares }) =>
      shares.filter((share) => share !== null),
    );
    const yMax = comparison
      ? Math.min(
          100,
          Math.max(10, Math.ceil((Math.max(...values) + 1) / 5) * 5),
        )
      : undefined;
    const yMin =
      yMax === undefined
        ? undefined
        : Math.max(
            0,
            Math.min(yMax - 10, Math.floor((Math.min(...values) - 1) / 5) * 5),
          );
    const dates = points.map((point) => Date.parse(point.date));
    const labelDates = (limit: number) => {
      if (range) {
        const [year, month] = range.start.split("-").map(Number);
        const [endYear, endMonth] = range.end.split("-").map(Number);
        const monthCount = (endYear - year) * 12 + endMonth - month;
        const step = Math.max(1, Math.ceil(monthCount / (limit - 1)));
        return Array.from(
          { length: Math.ceil(monthCount / step) },
          (_, index) => Date.UTC(year, month + index * step, 1),
        );
      }
      if (dates.length <= limit) return dates;
      return Array.from(
        { length: limit },
        (_, index) =>
          dates[Math.round((index * (dates.length - 1)) / (limit - 1))],
      );
    };
    const labelLimit = () => {
      const compact = element.clientWidth < 480;
      return range ? (compact ? 4 : 7) : compact ? 3 : 5;
    };
    let dateLabelLimit = labelLimit();
    const buildOption = (): ChartOption => {
      const showEndLabels =
        comparison && element.clientWidth >= 680 && names.length <= 6;
      return {
        useUTC: true,
        animation: false,
        textStyle: {
          fontFamily: "Geist Variable, Arial, sans-serif",
          color: axisLabelColor,
        },
        color: seriesColors,
        grid: comparison
          ? { top: 25, right: showEndLabels ? 77 : 20, bottom: 35, left: 46 }
          : { top: 16, right: 24, bottom: 30, left: 45 },
        tooltip: {
          trigger: "axis",
          renderMode: "richText",
          confine: true,
          backgroundColor: light
            ? "#ffffff"
            : comparison
              ? "#101e31"
              : "#162839",
          borderColor: light ? "#aac1d1" : comparison ? "#3a526a" : "#405a6b",
          textStyle: { color: light ? "#182b3b" : "#e8f0f7" },
          axisPointer: comparison
            ? { type: "line", lineStyle: { type: "dashed", color: "#718ba4" } }
            : undefined,
          valueFormatter: (value) =>
            typeof value === "number" && Number.isFinite(value)
              ? `${valueFormat.format(value)}%`
              : "—",
        },
        xAxis: {
          type: "time",
          min: range ? Date.parse(range.start) : undefined,
          max: range ? Date.parse(range.end) : undefined,
          axisLine: {
            lineStyle: {
              color: light ? "#b0c4d2" : comparison ? "#2c4259" : "#3c5365",
            },
          },
          axisTick: { show: false },
          axisLabel: {
            color: axisLabelColor,
            customValues: labelDates(dateLabelLimit),
            hideOverlap: true,
            margin: comparison ? 12 : undefined,
            formatter: (value: number) => dateFormat.format(value),
          },
        },
        yAxis: {
          type: "value",
          min: yMin,
          max: yMax,
          splitNumber: 4,
          axisLabel: { formatter: "{value}%", color: axisLabelColor },
          splitLine: {
            lineStyle: {
              color: light ? "#d3e2ec" : comparison ? "#263b538d" : "#273c4d",
              type: comparison ? "dashed" : "solid",
            },
          },
        },
        series: names.map((name, index) => {
          const color = seriesColors[index];
          const sameColorIndex = colors
            .slice(0, index)
            .filter((other) => other === colors[index]).length;
          const lineType = (["solid", "dashed", "dotted"] as const)[
            sameColorIndex % 3
          ];
          const symbol = ["circle", "diamond", "triangle", "rect"][
            sameColorIndex % 4
          ];
          const lastIndex = comparison
            ? points.findLastIndex(({ shares }) => shares[index] != null)
            : -1;
          const series: LineSeriesOption = {
            type: "line",
            name,
            symbol,
            symbolSize: range ? 4 : 6,
            connectNulls,
            encode: { x: 0, y: 1, tooltip: 1 },
            lineStyle: { width: 2.5, type: lineType },
            data: points.map((point, dateIndex) => [
              dates[dateIndex],
              point.shares[index],
            ]),
          };
          if (!comparison) return series;
          return {
            ...series,
            lineStyle: {
              width: 2.75,
              type: lineType,
              shadowColor: `${color}55`,
              shadowBlur: light ? 2 : 9,
            },
            itemStyle: { color, borderColor: markerBackground, borderWidth: 2 },
            areaStyle:
              names.length <= 4
                ? {
                    opacity: 1,
                    color: new graphic.LinearGradient(0, 0, 0, 1, [
                      { offset: 0, color: `${color}33` },
                      { offset: 0.62, color: `${color}0d` },
                      { offset: 1, color: `${color}00` },
                    ]),
                  }
                : undefined,
            endLabel: {
              show: showEndLabels && lastIndex === points.length - 1,
              color: light ? colorOnLight(colors[index], 0.45) : color,
              backgroundColor: markerBackground,
              borderColor: `${color}70`,
              borderWidth: 1,
              borderRadius: 5,
              padding: [4, 6],
              distance: 9,
              fontSize: 11,
              fontWeight: 600,
              formatter: ({ value }) =>
                Array.isArray(value) && typeof value[1] === "number"
                  ? `${valueFormat.format(value[1])}%`
                  : "",
            },
            labelLayout: { moveOverlap: "shiftY" },
            data: points.map(({ shares }, dateIndex) => ({
              value: [dates[dateIndex], shares[index]],
              symbolSize: dateIndex === lastIndex ? 11 : 4,
              itemStyle:
                dateIndex === lastIndex ? undefined : { borderWidth: 0 },
            })),
          };
        }),
      };
    };
    chart.setOption(buildOption());
    let chartWidth = element.clientWidth;
    const observer = new ResizeObserver(() => {
      chart.resize();
      const nextLimit = labelLimit();
      const crossedEndLabelBreakpoint =
        comparison && chartWidth >= 680 !== element.clientWidth >= 680;
      chartWidth = element.clientWidth;
      if (nextLimit !== dateLabelLimit || crossedEndLabelBreakpoint) {
        dateLabelLimit = nextLimit;
        chart.setOption(buildOption());
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [colors, connectNulls, light, locale, names, points, range, variant]);

  return <div ref={container} className="trend-chart" aria-hidden="true" />;
}
