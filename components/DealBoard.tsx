"use client";

import { useState, type DragEvent } from "react";
import { ToneSelect } from "./ui";
import { formatMoney, formatMoneyShort, isClosed, moveTo, total } from "@/lib/crm/deals";
import { accountName, formatDate, localToday } from "@/lib/crm/logic";
import { saveCrm } from "@/lib/crm/store";
import { STAGES, type CrmData, type Deal, type Stage } from "@/lib/crm/types";

type Props = { data: CrmData; deals: Deal[]; onEdit: (deal: Deal) => void };

export const saveStage = (deal: Deal, stage: Stage) =>
  saveCrm("PATCH", `deals/${deal.id}`, moveTo(deal, stage), `Deal moved to ${stage}`);

export const isLate = (deal: Deal) => !isClosed(deal.stage) && deal.close < localToday();

/** One column per stage. Cards move by dragging, or with their stage menu. */
export function DealBoard({ data, deals, onEdit }: Props) {
  const [target, setTarget] = useState<Stage | null>(null);

  function accept(event: DragEvent, stage: Stage) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setTarget(stage);
  }

  function drop(stage: Stage, id: string) {
    setTarget(null);
    const deal = deals.find((d) => d.id === id);
    if (deal && deal.stage !== stage) void saveStage(deal, stage);
  }

  return (
    <div className="board">
      {STAGES.map((stage) => {
        const inStage = deals.filter((deal) => deal.stage === stage);
        return (
          <section
            key={stage}
            className={target === stage ? "board-column target" : "board-column"}
            aria-label={`${stage} deals`}
            // Both are needed: a quick drag can end before the first dragover.
            onDragEnter={(event) => accept(event, stage)}
            onDragOver={(event) => accept(event, stage)}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
              setTarget((current) => (current === stage ? null : current));
            }}
            onDrop={(event) => {
              event.preventDefault();
              drop(stage, event.dataTransfer.getData("text/plain"));
            }}
          >
            <div className="board-head">
              <h3>
                {stage} <span className="muted">{inStage.length}</span>
              </h3>
              <span className="sub">{formatMoneyShort(total(inStage))}</span>
            </div>
            {inStage.map((deal) => (
              <article
                key={deal.id}
                className="deal"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData("text/plain", deal.id);
                  event.dataTransfer.effectAllowed = "move";
                }}
                onDragEnd={() => setTarget(null)}
              >
                <b dir="auto">{deal.title}</b>
                <span className="sub">{accountName(data, deal.account)}</span>
                <strong>{formatMoney(deal.value)}</strong>
                <span className={isLate(deal) ? "overdue" : "sub"}>
                  {isClosed(deal.stage) ? "Closed" : isLate(deal) ? "Was expected" : "Expected"} {formatDate(deal.close)}
                </span>
                <div className="result-row">
                  <StageSelect deal={deal} />
                  <button className="btn outline sm" aria-label={`Edit ${deal.title}`} onClick={() => onEdit(deal)}>
                    Edit
                  </button>
                </div>
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}

export const StageSelect = ({ deal }: { deal: Deal }) => (
  <ToneSelect
    label={`Stage of ${deal.title}`}
    values={STAGES}
    value={deal.stage}
    onSave={(stage) => saveStage(deal, stage as Stage)}
  />
);
