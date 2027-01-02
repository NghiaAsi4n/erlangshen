import { ChevronDown } from "lucide-react";
import { t } from "../i18n";
import { modelLabel } from "../studio";
import type { Effort, ModelOption } from "../types";
import { Menu, MenuDivider, MenuHeading, MenuItem, MenuSub } from "./Menu";

function effortLabel(effort: Effort): string {
  return { low: t("Thấp", "Low"), medium: t("Vừa", "Medium"), high: t("Cao", "High") }[effort];
}

interface ModelMenuProps {
  /** What the server can use now; the first one is its default. */
  models: ModelOption[];
  /** The model the user picked, or null for the default, which may fall back to another provider. */
  model: string | null;
  effort: Effort;
  side: "top" | "bottom";
  triggerClassName: string;
  onChange: (model: string | null) => void;
  onChangeEffort: (effort: Effort) => void;
}

/** Picks the AI model that writes the script, and how long it thinks. */
export function ModelMenu({ models, model, effort, side, triggerClassName, onChange, onChangeEffort }: ModelMenuProps) {
  const current = models.find((m) => m.id === model) ?? models[0];
  const efforts = current?.efforts ?? []; // a server of an older version does not send them
  return (
    <Menu
      label="Model"
      tooltipSide="top"
      openKey="I"
      className="shrink-0"
      trigger={
        <>
          {current ? (
            <>
              <span>{modelLabel(current.id)}</span>
              {efforts.length > 0 && <span className="text-faint">{effortLabel(effort)}</span>}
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
      popoverClassName="w-[290px] rounded-2xl! p-1.5!"
      hasSubmenus
    >
      {(close) =>
        current ? (
          <>
            <MenuHeading>Model</MenuHeading>
            {models.map((m, i) => (
              <MenuItem
                key={m.id}
                label={modelLabel(m.id)}
                badge={m.provider === "third-party" ? "third-party" : i === 0 ? t("Mặc định", "Default") : undefined}
                badgeTip={
                  m.provider === "third-party"
                    ? t("Lời thoại đi qua máy chủ bên thứ ba, mỗi lần dùng có thể tốn tiền", "The dialogue goes through a third-party server, and each use can cost money")
                    : t("Nếu model này lỗi, máy chủ thử nhà cung cấp khác", "If it fails, the server tries another provider")
                }
                shortcut={i < 9 ? String(i + 1) : undefined}
                checked={m === current}
                onClick={() => { close(); onChange(i === 0 ? null : m.id); }}
              />
            ))}
            {efforts.length > 0 && (
              <>
                <MenuDivider />
                <MenuSub label={t("Mức suy luận", "Effort")} value={effortLabel(effort)}>
                  {efforts.map((value) => (
                    <MenuItem key={value} label={effortLabel(value)} checked={value === effort} onClick={() => { close(); onChangeEffort(value); }} />
                  ))}
                </MenuSub>
              </>
            )}
          </>
        ) : (
          <MenuHeading>{t("Máy chủ chưa kết nối hoặc chưa có AI key.", "The server is offline or has no AI key.")}</MenuHeading>
        )
      }
    </Menu>
  );
}
