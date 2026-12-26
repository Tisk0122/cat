"use client"

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts"
import type { WeightRecord } from "@/lib/types"

interface WeightChartProps {
  weights: WeightRecord[]
  targetWeight?: number | null
}

export function WeightChart({ weights, targetWeight }: WeightChartProps) {
  const sorted = [...weights].sort((a, b) => a.date.toDate().getTime() - b.date.toDate().getTime())

  const chartData = sorted.map((record) => ({
    date: record.date.toDate().toLocaleDateString("ja-JP", {
      year: "2-digit",
      month: "numeric",
      day: "numeric",
    }),
    weight: record.weight,
  }))

  const values = sorted.map((record) => record.weight)
  if (targetWeight) values.push(targetWeight)
  const minValue = values.length > 0 ? Math.min(...values) : 0
  const maxValue = values.length > 0 ? Math.max(...values) : 10
  const pad = Math.max(0.5, (maxValue - minValue) * 0.15)
  const yMin = Math.max(0, Math.floor((minValue - pad) * 10) / 10)
  const yMax = Math.ceil((maxValue + pad) * 10) / 10

  return (
    <div className="w-full">
      <div className="w-full h-[250px] sm:h-[300px] md:h-[350px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 40 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              angle={-45}
              textAnchor="end"
              height={50}
              interval={chartData.length > 10 ? Math.floor(chartData.length / 6) : 0}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
              domain={[yMin, yMax]}
              width={44}
              tickFormatter={(value: number) => `${value.toFixed(1)}`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--card)",
                color: "var(--card-foreground)",
                border: "1px solid var(--border)",
                borderRadius: "0.5rem",
                fontSize: "14px",
              }}
              formatter={(value) => [`${Number(value).toFixed(2)} kg`, "体重"]}
            />
            <Line
              type="monotone"
              dataKey="weight"
              stroke="var(--primary)"
              strokeWidth={3}
              dot={{ fill: "var(--primary)", r: 5 }}
              name="体重"
            />
            {targetWeight ? (
              <ReferenceLine
                y={targetWeight}
                stroke="var(--muted-foreground)"
                strokeWidth={2}
                strokeDasharray="5 5"
                label={{
                  value: `目標 ${targetWeight.toFixed(2)}kg`,
                  position: "insideTopRight",
                  fontSize: 11,
                  fill: "var(--muted-foreground)",
                }}
              />
            ) : null}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
