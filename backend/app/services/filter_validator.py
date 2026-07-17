import re
from app.utils.logger import logger
from app.utils.errors import FilterValidationError

class FilterValidator:
    """Validates FFmpeg complex filter graphs for structural correctness before execution."""

    def __init__(self):
        pass

    def validate_all(self, filter_graph: str, input_files_count: int, output_mappings: list[str]) -> bool:
        """Runs all validation rules. Raises FilterValidationError if any check fails."""
        logger.info("Filter Validation Started...")
        try:
            self.validateEmptyChains(filter_graph)
            self.validateDuplicateLabels(filter_graph)
            self.validateInputMappings(filter_graph, input_files_count)
            self.validateOverlayReferences(filter_graph, input_files_count)
            self.validateOutputMappings(filter_graph, output_mappings)
            logger.info("Filter Validation Passed.")
            return True
        except FilterValidationError as e:
            logger.error(f"Filter Validation Failed: {e.technical_message}")
            raise

    def validateEmptyChains(self, filter_graph: str):
        """Verifies the filter graph string is not empty and has valid steps."""
        if not filter_graph or not filter_graph.strip():
            raise FilterValidationError(
                user_message="Video processing setup is empty. Please check composition clips.",
                technical_message="Filter graph string is empty or blank."
            )
        
        steps = [s.strip() for s in filter_graph.split(";") if s.strip()]
        if not steps:
            raise FilterValidationError(
                user_message="Video filter layout has no instructions.",
                technical_message="Splitting filter graph by semicolon yielded zero steps."
            )

    def validateDuplicateLabels(self, filter_graph: str):
        """Verifies that no output pad labels are defined multiple times."""
        # Find all output pads: labels at the end of a filter step, or labels defined after filters.
        # In FFmpeg syntax, output pads are square-bracketed terms. 
        # A simple scanner splits the graph by semicolon, and for each step, 
        # parses terms like [v_cropped_0] that are at the END or middle outputs of a filter string.
        steps = filter_graph.split(";")
        defined_outputs = []
        
        for step in steps:
            step = step.strip()
            if not step:
                continue
            
            # Find output labels. Output pads appear after the filter name/arguments.
            # Example: [0:v]crop=...[v_cropped_0]
            # We split by filter action (e.g. crop=..., scale=...) to see pads declared after it.
            # A simpler regex captures all pads inside the step.
            # Let's count pads. In FFmpeg, inputs appear before the filter, outputs appear after.
            # Example: "[0:v]crop=...[v0]; [v0][1:v]overlay=...[v1]"
            # Outputs are pads that are NOT at the beginning of the step.
            # Let's split each step by the last filter name (e.g., crop, scale, overlay, loudnorm, volume, concat, amix, setsar, format, fps, aresample, aformat, atrim, etc.)
            # If we find square brackets after the last filter keyword, those are output pads.
            # Alternatively, standard regex can extract all pads.
            # Let's parse outputs by looking at what lies after filter names.
            # Let's extract all pads:
            pads = re.findall(r"\[([a-zA-Z0-9_:]+)\]", step)
            if not pads:
                continue
            
            # The output pads are those which are NOT the inputs.
            # In standard single filter step: "[in1][in2]filter=args[out1][out2]"
            # We can parse this using regex:
            # Match the input pads at the start, then the filter name, then output pads at the end.
            match = re.match(r"^(\s*(?:\[[a-zA-Z0-9_:]+\]\s*)*)(.*?)((\s*\[[a-zA-Z0-9_:]+\]\s*)+)$", step)
            if match:
                out_part = match.group(3)
                out_pads = re.findall(r"\[([a-zA-Z0-9_:]+)\]", out_part)
                for out_pad in out_pads:
                    defined_outputs.append(out_pad)
            else:
                # Fallback: if we can't parse neatly, any pad not at the very start of the line could be an output.
                # Since steps are simple, let's look at pads.
                pass
                
        # Count frequencies
        dupes = {}
        for out in defined_outputs:
            dupes[out] = dupes.get(out, 0) + 1
            
        duplicate_labels = [k for k, v in dupes.items() if v > 1]
        if duplicate_labels:
            dupe_str = ", ".join(duplicate_labels)
            raise FilterValidationError(
                user_message="Conflict in video processing segments setup.",
                technical_message=f"Duplicate output labels defined in filter graph: {dupe_str}"
            )

    def validateInputMappings(self, filter_graph: str, input_files_count: int):
        """Verifies that all input file mappings (e.g., [0:v]) are within valid range."""
        input_pads = re.findall(r"\[([0-9]+):[va]\]", filter_graph)
        for pad in input_pads:
            idx = int(pad)
            if idx >= input_files_count:
                raise FilterValidationError(
                    user_message="Processing mapping error: referencing an invalid file source.",
                    technical_message=f"Filter graph references input index {idx} but only {input_files_count} inputs are loaded."
                )

    def validateOverlayReferences(self, filter_graph: str, input_files_count: int):
        """Verifies overlay filters do not use index bounds beyond input count."""
        # Find all overlays, e.g. [v_header_0][9:v]overlay=0:0[v_badge_0]
        # Check if the overlay input index is within range.
        overlays = re.findall(r"\[([a-zA-Z0-9_]+)\]\s*\[([0-9]+):[va]\]\s*overlay", filter_graph)
        for base, overlay_idx in overlays:
            idx = int(overlay_idx)
            if idx >= input_files_count:
                raise FilterValidationError(
                    user_message="Overlays mapping error: referencing an invalid graphic overlay file.",
                    technical_message=f"Overlay reference [ {base} ][ {idx}:v ] uses invalid input index {idx} (max index {input_files_count - 1})."
                )

    def validateOutputMappings(self, filter_graph: str, output_mappings: list[str]):
        """Verifies that the requested final output streams mapped are actually produced by the graph."""
        # Extract all output pads defined in the filter graph steps
        steps = filter_graph.split(";")
        defined_outputs = set()
        for step in steps:
            match = re.match(r"^(\s*(?:\[[a-zA-Z0-9_:]+\]\s*)*)(.*?)((\s*\[[a-zA-Z0-9_:]+\]\s*)+)$", step.strip())
            if match:
                out_part = match.group(3)
                out_pads = re.findall(r"\[([a-zA-Z0-9_:]+)\]", out_part)
                for out_pad in out_pads:
                    defined_outputs.add(out_pad)
                    
        for mapped in output_mappings:
            # Strip square brackets if any
            clean_mapped = mapped.replace("[", "").replace("]", "")
            if clean_mapped not in defined_outputs:
                raise FilterValidationError(
                    user_message="Video assembly setup mapping is broken.",
                    technical_message=f"Output mapping '{mapped}' was referenced but never declared or generated in the filter complex."
                )
