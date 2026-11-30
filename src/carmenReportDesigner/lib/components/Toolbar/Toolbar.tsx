/**
 * Toolbox rail: a narrow vertical strip of icon buttons, one per tool
 * (select + each element type). The active tool is kept in the designer
 * store. Names live in title/aria-label so the strip stays compact.
 */
import { Fragment } from "react";
import { useT } from "../../i18n";
import { useDesignerStore, useDesignerStoreApi } from "../../store";
import { Icon } from "../icons";
import { ELEMENT_TOOLS, type ToolType } from "../tools";
import "../Toolbar/Toolbar.css";

export function Toolbar() {
  const api = useDesignerStoreApi();
  const activeTool = useDesignerStore((s) => s.activeTool);
  const t = useT();

  const nameOf = (type: ToolType) => (type === "select" ? t.toolbar.select : t.elementTypes[type]);

  return (
    <nav className="toolbox" aria-label={t.toolbar.tools}>
      {ELEMENT_TOOLS.map((tool, index) => (
        <Fragment key={tool.type}>
          <button
            type="button"
            className={`toolbox-btn${activeTool === tool.type ? " active" : ""}`}
            title={tool.shortcut ? `${nameOf(tool.type)} (${tool.shortcut})` : nameOf(tool.type)}
            aria-label={nameOf(tool.type)}
            aria-pressed={activeTool === tool.type}
            onClick={() => api.getState().setActiveTool(tool.type)}
          >
            <Icon name={tool.icon} size={18} />
          </button>
          {index === 0 ? <div className="toolbox-sep" /> : null}
        </Fragment>
      ))}
    </nav>
  );
}
