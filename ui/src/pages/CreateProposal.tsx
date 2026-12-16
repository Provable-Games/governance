import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Trash2,
  AlertCircle,
  FileText,
  Code,
  Scroll,
  Eye,
  Edit3,
  PlayCircle,
  Loader2,
} from "lucide-react";
import { useGovernor } from "@/hooks/useGovernor";
import { useConfetti } from "@/hooks/useConfetti";
import { type Call, hash } from "starknet";
import { GOVERNANCE_PARAMS, DAO_TREASURY_ADDRESS } from "@/lib/constants";
import { useGovernanceParams } from "@/hooks/useProposals";
import { PageHeader } from "@/components/gov/Panel";
import { formatPercent, formatSeconds, formatVotes } from "@/lib/format";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useAccount } from "@starknet-react/core";
import { getEntrypointName, getContractName } from "@/lib/contractMappings";
import {
  parseRawCalls,
  parseTransferCalldata,
  parseApprovalCalldata,
} from "@/lib/utils/callParsers";
import { CallCard } from "@/components/gov/CallCard";
import { callKind } from "@/lib/calls";
import { useToast } from "@/hooks/use-toast";
import {
  isSimulationServiceError,
  simulateProposal,
  type SimulationResult,
} from "@/lib/simulation";
import { SimulationResults } from "@/components/SimulationResults";

export function CreateProposal() {
  // Read from the governor; the constants are the fallback if RPC fails.
  const params = useGovernanceParams();
  const [description, setDescription] = useState("");
  const [calls, setCalls] = useState<Call[]>([]);
  const [isAddingCall, setIsAddingCall] = useState(false);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [inputMode, setInputMode] = useState<"manual" | "raw">("manual");
  const [rawCallsInput, setRawCallsInput] = useState("");

  // Form state for new call
  const [newCall, setNewCall] = useState<Call>({
    contractAddress: "",
    entrypoint: "",
    calldata: [],
  });
  const [calldataInput, setCalldataInput] = useState("");

  // Simulation state
  const [simulationResult, setSimulationResult] =
    useState<SimulationResult | null>(null);
  const [simulationServiceUnavailable, setSimulationServiceUnavailable] =
    useState(false);
  const [isSimulating, setIsSimulating] = useState(false);

  // Reset simulation when calls change
  useEffect(() => {
    setSimulationResult(null);
    setSimulationServiceUnavailable(false);
  }, [calls]);

  const { createProposal } = useGovernor();
  const { fireConfetti } = useConfetti();
  const { isConnected } = useAccount();
  const { toast } = useToast();

  const addCall = () => {
    if (newCall.contractAddress && newCall.entrypoint) {
      let parsedCalldata: string[];

      try {
        // Special handling for transfer calls
        if (newCall.entrypoint.toLowerCase() === "transfer") {
          parsedCalldata = parseTransferCalldata(calldataInput);
        } else if (newCall.entrypoint.toLowerCase() === "approve") {
          // Special handling for approval calls
          parsedCalldata = parseApprovalCalldata(calldataInput);
        } else {
          // Default: parse as comma-separated values
          parsedCalldata = calldataInput
            .split(",")
            .map((v) => v.trim())
            .filter((v) => v);
        }

        // Hash the entrypoint name to get the selector for manual entry
        const selector = hash.getSelectorFromName(newCall.entrypoint);

        setCalls([
          ...calls,
          {
            contractAddress: newCall.contractAddress,
            entrypoint: selector, // Store the hashed selector
            calldata: parsedCalldata,
          },
        ]);
        setNewCall({
          contractAddress: "",
          entrypoint: "",
          calldata: [],
        });
        setCalldataInput("");
        setIsAddingCall(false);
      } catch (error) {
        console.error("Failed to parse calldata:", error);
        toast({
          variant: "destructive",
          title: "Failed to parse calldata",
          description:
            error instanceof Error ? error.message : "Failed to parse calldata",
        });
      }
    }
  };

  const removeCall = (index: number) => {
    setCalls(calls.filter((_, i) => i !== index));
  };

  const loadRawCalls = () => {
    try {
      const parsedCalls = parseRawCalls(rawCallsInput);
      setCalls(parsedCalls);
      setRawCallsInput("");
      toast({
        title: "Calls loaded successfully",
        description: `Successfully loaded ${parsedCalls.length} call(s)`,
      });
    } catch (error) {
      console.error("Failed to parse raw calls:", error);
      toast({
        variant: "destructive",
        title: "Failed to parse raw calls",
        description:
          error instanceof Error ? error.message : "Failed to parse raw calls",
      });
    }
  };

  const handleSubmit = async () => {
    try {
      const txHash = await createProposal(calls, description);
      // Fire confetti on successful proposal creation!
      fireConfetti();
      toast({
        title: "Proposal created successfully!",
        description: txHash
          ? `Transaction hash: ${txHash.slice(0, 10)}...${txHash.slice(-8)}`
          : "Your proposal has been submitted to the blockchain.",
      });
    } catch (error) {
      console.error("Failed to create proposal:", error);
      toast({
        variant: "destructive",
        title: "Failed to create proposal",
        description:
          error instanceof Error
            ? error.message
            : "An error occurred while creating the proposal",
      });
    }
  };

  const handleSimulate = async () => {
    if (calls.length === 0) {
      toast({
        variant: "destructive",
        title: "No calls to simulate",
        description: "Add at least one execution call before simulating.",
      });
      return;
    }

    setIsSimulating(true);
    setSimulationResult(null);
    setSimulationServiceUnavailable(false);

    try {
      // Convert calls to simulation format
      const simulationCalls = calls.map((call) => ({
        to: call.contractAddress,
        selector: call.entrypoint, // Already hashed when using manual input
        calldata: call.calldata as string[],
      }));

      const result = await simulateProposal(
        DAO_TREASURY_ADDRESS,
        simulationCalls,
      );

      setSimulationResult(result);

      if (result.success) {
        toast({
          title: "Simulation successful",
          description: "The proposal would execute successfully on mainnet.",
        });
      } else {
        toast({
          variant: "destructive",
          title: "Simulation failed",
          description:
            result.revertReason || "The proposal would fail if executed.",
        });
      }
    } catch (error) {
      console.error("Simulation error:", error);
      if (isSimulationServiceError(error)) {
        setSimulationServiceUnavailable(true);
        toast({
          title: "Simulation service unavailable",
          description:
            "The simulator could not complete the request. You can still submit the proposal.",
        });
        return;
      }

      toast({
        variant: "destructive",
        title: "Simulation error",
        description:
          error instanceof Error
            ? error.message
            : "Failed to run simulation. Make sure the simulator service is running.",
      });
    } finally {
      setIsSimulating(false);
    }
  };

  // Simulation is advisory only: a failed simulation surfaces a warning but
  // never blocks submission, since some proposals require custom storage state
  // the simulator can't reproduce.
  const simulationFailed = simulationResult ? !simulationResult.success : false;

  // The first markdown heading (#) is extracted and used as the proposal's
  // title on the proposals list cards and the detail page header. Mirror that
  // logic here so the author can see exactly what their title will be.
  const titleLine = description
    .split("\n")
    .find((line) => line.trim().startsWith("#"));
  const previewTitle = titleLine
    ? titleLine.replace(/^#+\s*/, "").trim()
    : "";

  return (
    <div className="max-w-4xl mx-auto space-y-4 sm:space-y-6">
      <PageHeader
        title="Create proposal"
        description="Describe the change and the on-chain actions to run if it passes. Proposals can't be edited once submitted."
        className="pb-2"
      />

      {/* Description Section */}
      <div className="rounded-lg border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-0 mb-4">
          <div className="flex items-center gap-2">
            <Scroll className="h-5 w-5 sm:h-6 sm:w-6 text-gold" />
            <h2 className="text-h2 text-fg">
              Proposal Description
            </h2>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsPreviewMode(!isPreviewMode)}
            className="self-end sm:self-auto border-line hover:bg-raised hover:border-gold"
          >
            {isPreviewMode ? (
              <>
                <Edit3 className="mr-2 h-4 w-4" />
                Edit
              </>
            ) : (
              <>
                <Eye className="mr-2 h-4 w-4" />
                Preview
              </>
            )}
          </Button>
        </div>
        <p className="text-sm text-fg-2 mb-4">
          Use markdown to provide a detailed description of your proposal. The
          first heading (a line starting with{" "}
          <code className="text-gold bg-bg/60 px-1 rounded">
            #
          </code>
          ) becomes the proposal's title on cards and the detail page.
        </p>
        <div className="space-y-2">
          {isPreviewMode ? (
            <div className="space-y-3">
              {/* Card title preview — shows exactly what will be used as the title */}
              {description &&
                (previewTitle ? (
                  <div className="rounded-lg border border-gold/50 bg-gold/5 p-3">
                    <p className="label mb-1">
                      Card title (from first{" "}
                      <code className="text-gold">#</code> heading)
                    </p>
                    <p className="font-bold text-lg text-gold">
                      {previewTitle}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-lg border border-warn/50 bg-warn/10 p-3 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-warn mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-warn">
                      No <code className="text-warn">#</code> heading found.
                      This proposal will fall back to a generic title like{" "}
                      <span className="font-semibold">"Proposal 123"</span>. Add
                      a line starting with{" "}
                      <code className="text-warn">#</code> to set a title.
                    </p>
                  </div>
                ))}
              <div className="min-h-[200px] p-4 bg-bg/60 border-2 border-line rounded-lg">
                {description ? (
                  <div className="prose prose-invert prose-sm max-w-none prose-headings:text-gold prose-headings:prose-p:text-fg-2 prose-p:my-3 prose-ul:text-fg-2 prose-ol:text-fg-2 prose-li:my-1 prose-strong:text-fg prose-code:text-gold prose-code:bg-bg/60 prose-code:px-1 prose-code:rounded">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {description}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <p className="text-fg-3 italic">
                    No description to preview. Write something in edit mode to
                    see the preview.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <Textarea
              id="description"
              placeholder={`# Proposal Title

## Summary
Brief overview of what this proposal aims to achieve.`}
              className="min-h-[200px] font-mono text-sm bg-bg/60 border-line focus:border-gold"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          )}
          <p className="text-xs text-fg-3">
            Markdown formatting is supported. Use the template above as a guide.
            The first <code className="text-gold">#</code> heading is used
            as the title — switch to PREVIEW to see it.
          </p>
        </div>
      </div>

      {/* Execution Calls Section */}
      <div className="rounded-lg border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-0 mb-4">
          <div className="flex items-center gap-2">
            <Code className="h-5 w-5 sm:h-6 sm:w-6 text-gold" />
            <h2 className="text-h2 text-fg">
              Execution Calls
            </h2>
          </div>
          <div className="flex gap-2 self-end sm:self-auto">
            <Button
              variant={inputMode === "manual" ? "default" : "outline"}
              size="sm"
              onClick={() => setInputMode("manual")}
              className={
                inputMode === "manual"
                  ? "text-xs sm:text-sm"
                  : "border-line hover:bg-raised hover:border-gold text-xs sm:text-sm"
              }
            >
              Manual
            </Button>
            <Button
              variant={inputMode === "raw" ? "default" : "outline"}
              size="sm"
              onClick={() => setInputMode("raw")}
              className={
                inputMode === "raw"
                  ? "text-xs sm:text-sm"
                  : "border-line hover:bg-raised hover:border-gold text-xs sm:text-sm"
              }
            >
              Raw JSON
            </Button>
          </div>
        </div>
        <p className="text-sm text-fg-2 mb-4">
          {inputMode === "manual"
            ? "Define the contract calls that will be executed if this proposal passes"
            : "Paste raw call data in RPC format (as a JSON array)"}
        </p>

        <div className="space-y-4">
          {/* Raw JSON Input Mode */}
          {inputMode === "raw" && (
            <div className="border-2 border-gold/50 rounded-lg p-6 space-y-4 bg-gold/5">
              <div className="space-y-2">
                <Label
                  htmlFor="raw-calls"
                  className="label"
                >
                  Raw Call Data (JSON Array)
                </Label>
                <Textarea
                  id="raw-calls"
                  placeholder='[
  "0x5",
  "0x42dd777885ad2c116be96d4d634abc90a26a790ffb5871e037dd5ae7d2ec86b",
  "0x83afd3f4caedc6eebf44246fe54e38c95e3179a5ec9ea81740eca5b482d12e",
  "0x3",
  "0x2e0af29598b407c8716b17f6d2795eca1b471413fa03fb145a5e33722184067",
  "0x42ff1c6ba75138f",
  "0x0",
  ...
]'
                  className="min-h-[300px] font-mono text-sm bg-bg/60 border-line focus:border-gold"
                  value={rawCallsInput}
                  onChange={(e) => setRawCallsInput(e.target.value)}
                />
                <div className="text-xs text-fg-3 space-y-1">
                  <p>
                    Format: [num_calls, target, selector, calldata_len,
                    ...calldata, ...]
                  </p>
                  <p>
                    First element is the number of calls (hex), followed by call
                    data in sequence.
                  </p>
                  <p>
                    Each call consists of: target address, selector (hex),
                    calldata length (hex), and calldata items.
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button onClick={loadRawCalls} className="">
                  Load calls
                </Button>
                {calls.length > 0 && (
                  <Button
                    variant="outline"
                    className="border-against/40 text-against hover:bg-against/10"
                    onClick={() => setCalls([])}
                  >
                    Clear all
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Manual Input Mode */}
          {inputMode === "manual" && calls.length === 0 && !isAddingCall && (
            <div className="text-center py-12 border-2 border-dashed border-line rounded-lg">
              <Code className="h-12 w-12 mx-auto mb-3 text-fg-3" />
              <p className="text-fg-2 mb-4">No execution calls added yet</p>
              <Button
                onClick={() => setIsAddingCall(true)}
                className=""
              >
                <Plus className="mr-2 h-4 w-4" />
                Add call
              </Button>
            </div>
          )}

          {calls.map((call, index) => {
            const entrypointName = getEntrypointName(call.entrypoint);
            const contractName = getContractName(call.contractAddress);

            return (
              <div
                key={index}
                className="border border-line rounded-lg p-6 bg-bg/60 space-y-4"
              >
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-2">
                    <Badge className="border-gold/40 bg-gold/15 text-gold">Call #{index + 1}</Badge>
                    <Badge
                      variant="outline"
                      className="border-gold text-gold"
                    >
                      {entrypointName}
                    </Badge>
                    {contractName && (
                      <Badge
                        variant="outline"
                        className="border-info/60 text-info"
                      >
                        {contractName}
                      </Badge>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeCall(index)}
                    className="hover:bg-against/10 hover:text-against"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>

                {/* Render call display using shared components */}
                {/* Same card voters will see on the proposal page */}
                <CallCard
                  group={{ start: index, calls: [call], kind: callKind(call) }}
                />
              </div>
            );
          })}

          {inputMode === "manual" && isAddingCall && (
            <div className="border-2 border-gold/50 rounded-lg p-6 space-y-4 bg-gold/5">
              <div className="font-bold text-lg text-gold">
                New Call
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="contract-address"
                  className="label"
                >
                  Contract Address
                </Label>
                <Input
                  id="contract-address"
                  placeholder="0x..."
                  className="bg-bg/60 border-line focus:border-gold"
                  value={newCall.contractAddress}
                  onChange={(e) =>
                    setNewCall({ ...newCall, contractAddress: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="entrypoint"
                  className="label"
                >
                  Function Entrypoint
                </Label>
                <Input
                  id="entrypoint"
                  placeholder="e.g., transfer, approve, mint"
                  className="bg-bg/60 border-line focus:border-gold"
                  value={newCall.entrypoint}
                  onChange={(e) =>
                    setNewCall({ ...newCall, entrypoint: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="calldata"
                  className="label"
                >
                  Calldata (Optional)
                </Label>
                <Textarea
                  id="calldata"
                  placeholder={
                    newCall.entrypoint.toLowerCase() === "transfer"
                      ? "For transfer: recipient_address, amount\nExample: 0x123..., 1000000000000000000"
                      : newCall.entrypoint.toLowerCase() === "approve"
                        ? "For approve: spender_address, amount\nExample: 0x123..., 1000000000000000000"
                        : "Enter comma-separated values for calldata"
                  }
                  className="font-mono text-sm bg-bg/60 border-line focus:border-gold"
                  value={calldataInput}
                  onChange={(e) => setCalldataInput(e.target.value)}
                />
                {newCall.entrypoint.toLowerCase() === "transfer" && (
                  <p className="text-xs text-gold">
                    Transfer calls will automatically convert the amount to u256
                    format
                  </p>
                )}
                {newCall.entrypoint.toLowerCase() === "approve" && (
                  <p className="text-xs text-info">
                    Approval calls will automatically convert the amount to u256
                    format. Use max u256 for unlimited approval.
                  </p>
                )}
              </div>

              <div className="flex gap-2">
                <Button onClick={addCall} className="">
                  Add call
                </Button>
                <Button
                  variant="outline"
                  className="border-line hover:bg-raised hover:border-gold"
                  onClick={() => {
                    setIsAddingCall(false);
                    setNewCall({
                      contractAddress: "",
                      entrypoint: "",
                      calldata: [],
                    });
                    setCalldataInput("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {inputMode === "manual" && calls.length > 0 && !isAddingCall && (
            <Button
              variant="outline"
              className="w-full border-line hover:bg-raised hover:border-gold hover:text-gold"
              onClick={() => setIsAddingCall(true)}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add another call
            </Button>
          )}
        </div>
      </div>

      {/* Preview & Submit Section */}
      <div className="rounded-lg border border-line bg-surface p-4 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <FileText className="h-5 w-5 sm:h-6 sm:w-6 text-gold" />
          <h2 className="text-h2 text-fg">
            Preview & Submit
          </h2>
        </div>
        <p className="text-sm text-fg-2 mb-4">
          Review your proposal before submitting it for voting
        </p>

        <div className="space-y-4">
          <div className="rounded-lg border border-line p-6 bg-gold/5">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-6 w-6 text-gold mt-0.5 flex-shrink-0" />
              <div className="space-y-2 text-sm">
                <p className="font-bold text-fg">
                  Before submitting:
                </p>
                <ul className="list-disc list-inside space-y-1 text-fg-2">
                  <li>
                    Ensure you have enough tokens to meet the proposal threshold
                  </li>
                  <li>
                    Double-check all contract addresses and function calls
                  </li>
                  <li>
                    Consider discussing your proposal in the community forum
                    first
                  </li>
                  <li>Proposals cannot be edited once submitted</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="border-t border-line pt-4 space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-fg-3">
                Proposal threshold
              </span>
              <span className="num font-semibold text-fg">
                {params ? `${formatVotes(params.proposalThreshold)} votes` : GOVERNANCE_PARAMS.PROPOSAL_THRESHOLD}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-fg-3">
                Voting delay
              </span>
              <span className="num font-semibold text-fg">
                {params ? formatSeconds(params.votingDelay) : GOVERNANCE_PARAMS.VOTING_DELAY}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-fg-3">
                Voting period
              </span>
              <span className="num font-semibold text-fg">
                {params ? formatSeconds(params.votingPeriod) : GOVERNANCE_PARAMS.VOTING_PERIOD}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-fg-3">
                Quorum (For + Abstain)
              </span>
              <span className="num font-semibold text-fg">
                {params?.quorumFraction ? `${formatPercent(params.quorumFraction)} of supply` : GOVERNANCE_PARAMS.QUORUM_REQUIRED}
              </span>
            </div>
          </div>

          {/* Simulation Results */}
          {simulationResult && (
            <SimulationResults
              result={simulationResult}
              onClose={() => setSimulationResult(null)}
            />
          )}
          {simulationServiceUnavailable && (
            <div className="rounded-lg border border-gold/60 bg-gold/10 p-4 text-sm text-gold">
              Simulation service is unavailable. Review the calls carefully
              before submitting.
            </div>
          )}

          {/* Simulate Button */}
          <Button
            variant="outline"
            className="w-full border-2 border-gold bg-transparent hover:bg-raised text-gold text-lg py-6"
            disabled={calls.length === 0 || isSimulating}
            onClick={handleSimulate}
          >
            {isSimulating ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Simulating…
              </>
            ) : (
              <>
                <PlayCircle className="mr-2 h-5 w-5" />
                Simulate proposal
              </>
            )}
          </Button>

          {/* Submit Button */}
          <Button
            className="w-full text-lg py-6"
            disabled={!description || !isConnected}
            onClick={handleSubmit}
            title={
              !isConnected
                ? "Please connect your wallet to submit a proposal"
                : simulationFailed
                  ? "The simulation failed. You can still submit, but review the calls carefully first."
                  : undefined
            }
          >
            <Scroll className="mr-2 h-5 w-5" />
            Submit proposal
          </Button>
          {!isConnected && (
            <p className="text-sm text-gold text-center">
              Please connect your wallet to submit a proposal
            </p>
          )}
          {isConnected && simulationFailed && (
            <p className="text-sm text-gold text-center">
              The simulation failed. You can still submit this proposal, but
              review the calls carefully before doing so.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
