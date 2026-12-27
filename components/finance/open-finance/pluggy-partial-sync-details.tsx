import type { PluggyPartialSyncDetailsProps } from "@/lib/interfaces/components/open-finance";

export function PluggyPartialSyncDetails({ banks }: PluggyPartialSyncDetailsProps) {
  return (
    <>
      {banks.names.length ? (
        <span className="block wrap-anywhere">
          <span>Sem atualização completa:</span>{" "}
          <span data-user-content className="font-medium">{banks.names.join(", ")}</span>
          {banks.hasUnnamed ? <span> e outras conexões</span> : null}
        </span>
      ) : null}
      <span className="block">Veja os detalhes em Configurações.</span>
    </>
  );
}
