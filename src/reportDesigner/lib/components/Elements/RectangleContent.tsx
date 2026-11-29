import type { RectangleElement } from "../../../types";

export function RectangleContent({ element }: { element: RectangleElement }) {
  return (
    <div
      className="rectangle-element-content"
      style={{
        backgroundColor: element.fillColor,
        border: `${element.borderWidth}px solid ${element.borderColor}`,
        borderRadius: `${element.borderRadius}px`,
      }}
    />
  );
}
