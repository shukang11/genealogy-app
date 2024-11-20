import { Component } from 'solid-js';

interface Props {
  depth: number;
  y: number;
}

export const GenerationLabel: Component<Props> = (props) => {
  return (
    <g transform={`translate(${props.y},0)`}>
      <line
        x1="0"
        y1="-40"
        x2="0"
        y2="600"
        stroke="#eee"
        stroke-width="1"
        stroke-dasharray="4,4"
      />
      <g transform="translate(-20, 30)">
        <rect
          x="-20"
          y="-15"
          width="40"
          height="40"
          rx="4"
          fill="#f0f0f0"
          stroke="#ccc"
          stroke-width="1"
        />
        <text
          text-anchor="middle"
          dy="5"
          fill="#666"
          style={{ 
            "font-size": "14px",
            "font-weight": "bold"
          }}
        >
          {`${props.depth + 1}代`}
        </text>
      </g>
    </g>
  );
}; 