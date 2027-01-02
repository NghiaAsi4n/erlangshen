import { ChevronDown } from "lucide-react";
import { t } from "../i18n";
import { modelLabel } from "../studio";
import type { ModelOption } from "../types";
import { Menu, MenuDivider, MenuHeading, MenuItem } from "./Menu";

interface ModelMenuProps {
  /** What the server can use now; the first one is what it tries first by itself. */
  models: ModelOption[];
  /** The model the user picked, or null to leave the choice to the server. */
  model: string | null;
  side: "top" | "bottom";
  triggerClassName: string;
  onChange: (model: string | null) => void;
}

/** Picks the AI model that writes the script. */
export function ModelMenu({ models, model, side, triggerClassName, onChange }: ModelMenuProps) {
  const auto = t("Tự động", "Auto");
  return (
    <Menu
      label={t("Model viết kịch bản", "Model that writes the script")}
      className="shrink-0"
      trigger={
        <>
          {models.length > 0 ? (
            <>
              <span>{modelLabel(model ?? models[0].id)}</span>
              {!model && <span className="text-faint">{auto}</span>}
            </>
          ) : (
            <span className="text-faint">{t("Chưa có model", "No model")}</span>
          )}
          <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
        </>
      }
      triggerClassName={triggerClassName}
      side={side}
      align="right"
      popoverClassName="w-[270px]"
    >
      {(close) =>
        models.length > 0 ? (
          <>
            <MenuHeading>{t("Model viết kịch bản", "Model that writes the script")}</MenuHeading>
            {models.map((m) => (
              <MenuItem key={m.id} label={modelLabel(m.id)} checked={m.id === model} onClick={() => { close(); onChange(m.id); }} />
            ))}
            <MenuDivider />
            <MenuItem
              label={auto}
              hint={t("Đổi nhà cung cấp khi có lỗi", "Switches provider if one fails")}
              checked={!model}
              onClick={() => { close(); onChange(null); }}
            />
          </>
        ) : (
          <MenuHeading>{t("Máy chủ chưa kết nối hoặc chưa có AI key.", "The server is offline or has no AI key.")}</MenuHeading>
        )
      }
    </Menu>
  );
}
