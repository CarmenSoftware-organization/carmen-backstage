import type { ReportElement, ImageElement } from "../../../types";
import { useT } from "../../i18n";
import { PropSection } from "./PropSection";
import { PropRow } from "./PropRow";

export interface ImagePropertiesProps {
  element: ImageElement;
  onUpdate: (id: string, updates: Partial<ReportElement>) => void;
}

export function ImageProperties({ element, onUpdate }: ImagePropertiesProps) {
  const t = useT();
  const set = (patch: Partial<ImageElement>) => onUpdate(element.id, patch as Partial<ReportElement>);
  return (
    <PropSection title={t.props.imageProps}>
      <PropRow label={t.props.imageUrl} bind="src">
        <input type="text" className="prop-input" value={element.src} placeholder={t.props.imageUrlPlaceholder}
          onChange={(e) => set({ src: e.target.value })} />
      </PropRow>
      <PropRow label={t.props.fit}>
        <select className="prop-select" value={element.objectFit}
          onChange={(e) => set({ objectFit: e.target.value as ImageElement["objectFit"] })}>
          <option value="contain">{t.props.contain}</option>
          <option value="cover">{t.props.cover}</option>
          <option value="fill">{t.props.stretch}</option>
        </select>
      </PropRow>
      <PropRow label={t.props.dataField}>
        <input type="text" className="prop-input" value={element.dataField || ""}
          onChange={(e) => set({ dataField: e.target.value })} />
      </PropRow>
    </PropSection>
  );
}
