import json
import logging
import re
import traceback
from pathlib import Path
from typing import List, Tuple
import azure.cognitiveservices.speech as speechsdk
from app.utils.logger import logger

class AzureSpeechError(Exception):
    def __init__(self, message: str, state: str):
        super().__init__(message)
        self.state = state  # e.g. "Network connection failed", "Authentication Failure", etc.

class AzureSpeechService:
    def __init__(self, subscription_key: str, region: str):
        self.subscription_key = subscription_key
        self.region = region

    def text_to_speech(self, text: str, output_wav_path: Path) -> Tuple[float, List[dict]]:
        """
        Synthesize text to a WAV file and collect word boundary events to build word timestamps.
        Returns:
            Tuple of (audio_duration_seconds, list of raw word timings).
        """
        if not self.subscription_key or not self.region:
            raise AzureSpeechError("Azure speech credentials are not configured.", "Authentication Failure")

        logger.info("AzureSpeechService: Narration generation started")
        
        try:
            speech_config = speechsdk.SpeechConfig(subscription=self.subscription_key, region=self.region)
            speech_config.speech_synthesis_voice_name = "en-US-GuyNeural"
            
            # Use raw WAV output config
            audio_config = speechsdk.audio.AudioOutputConfig(filename=output_wav_path.as_posix())
            synthesizer = speechsdk.SpeechSynthesizer(speech_config=speech_config, audio_config=audio_config)
            
            word_timings = []
            
            def on_word_boundary(evt):
                # audio_offset is in ticks (100ns). Convert to seconds.
                offset_sec = evt.audio_offset / 10000000.0
                word_timings.append({
                    "word": evt.text,
                    "startTime": offset_sec,
                    "textOffset": evt.text_offset,
                    "wordLength": evt.word_length
                })
                
            synthesizer.synthesis_word_boundary.connect(on_word_boundary)
            
            result = synthesizer.speak_text_async(text).get()
            
            if result.reason == speechsdk.ResultReason.SynthesizingAudioCompleted:
                duration = result.audio_duration.total_seconds()
                logger.info(f"AzureSpeechService: Narration generation completed. Duration: {duration:.2f}s")
                return duration, word_timings
                
            elif result.reason == speechsdk.ResultReason.Canceled:
                cancel_details = speechsdk.CancellationDetails(result)
                err_msg = cancel_details.error_details or "Speech synthesis canceled."
                
                # Determine state/category
                state = "Speech service unavailable"
                err_msg_lower = err_msg.lower()
                
                if "rate limit" in err_msg_lower or "too many requests" in err_msg_lower or "429" in err_msg_lower or "quota" in err_msg_lower:
                    state = "Azure quota exceeded"
                elif cancel_details.error_code == speechsdk.CancellationErrorCode.ConnectionFailure or "connection" in err_msg_lower or "dns" in err_msg_lower or "network" in err_msg_lower or "resolv" in err_msg_lower or "host" in err_msg_lower:
                    state = "Network connection failed"
                elif cancel_details.error_code == speechsdk.CancellationErrorCode.AuthenticationFailure or "auth" in err_msg_lower or "401" in err_msg_lower or "unauthorized" in err_msg_lower or "key" in err_msg_lower or "region" in err_msg_lower:
                    if "subscription" in err_msg_lower or "key" in err_msg_lower:
                        state = "Invalid subscription key"
                    elif "region" in err_msg_lower or "location" in err_msg_lower:
                        state = "Invalid region"
                    else:
                        state = "Authentication Failure"
                elif "unavailable" in err_msg_lower or "503" in err_msg_lower:
                    state = "Speech service unavailable"
                
                # Parse HTTP status if available
                http_status = None
                status_match = re.search(r'\b(401|403|429|503|500|400)\b', err_msg)
                if status_match:
                    http_status = int(status_match.group(1))

                # Log the COMPLETE Azure cancellation details & traceback
                tb = traceback.format_exc()
                logger.error(
                    "AzureSpeechService: Complete Synthesis Cancellation Exception:\n"
                    f"  Cancellation Reason: {cancel_details.reason}\n"
                    f"  Cancellation Error Code: {cancel_details.error_code}\n"
                    f"  Azure Error Details: {err_msg}\n"
                    f"  HTTP Status: {http_status}\n"
                    f"  Traceback:\n{tb}"
                )
                
                raise AzureSpeechError(err_msg, state)
            else:
                raise AzureSpeechError("Unknown synthesis failure.", "Speech service unavailable")
                
        except AzureSpeechError:
            raise
        except Exception as e:
            err_msg = str(e)
            tb = traceback.format_exc()
            logger.error(
                "AzureSpeechService: Speech synthesis failed unexpectedly:\n"
                f"  Details: {err_msg}\n"
                f"  Traceback:\n{tb}"
            )
            state = "Speech service unavailable"
            err_msg_lower = err_msg.lower()
            if "host" in err_msg_lower or "connect" in err_msg_lower or "network" in err_msg_lower or "dns" in err_msg_lower:
                state = "Network connection failed"
            elif "auth" in err_msg_lower or "key" in err_msg_lower or "unauthorized" in err_msg_lower:
                state = "Authentication Failure"
            raise AzureSpeechError(err_msg, state)

    def speech_to_text(self, audio_wav_path: Path) -> List[dict]:
        """
        Transcribe audio to extract word-level timestamps using Azure STT in Detailed mode.
        Returns:
            List of raw word timings: [ { "word": "...", "startTime": ..., "endTime": ... } ].
        """
        if not self.subscription_key or not self.region:
            raise AzureSpeechError("Azure speech credentials are not configured.", "Authentication Failure")

        logger.info(f"AzureSpeechService: STT generation started for: {audio_wav_path.name}")
        
        if not audio_wav_path.exists():
            raise AzureSpeechError(f"Audio file for transcription not found: {audio_wav_path.as_posix()}", "Speech service unavailable")
            
        try:
            speech_config = speechsdk.SpeechConfig(subscription=self.subscription_key, region=self.region)
            speech_config.output_format = speechsdk.OutputFormat.Detailed
            
            audio_config = speechsdk.audio.AudioConfig(filename=audio_wav_path.as_posix())
            recognizer = speechsdk.SpeechRecognizer(speech_config=speech_config, audio_config=audio_config)
            
            result = recognizer.recognize_once_async().get()
            
            if result.reason == speechsdk.ResultReason.RecognizedSpeech:
                detailed_json = json.loads(result.json)
                nbest = detailed_json.get("NBest", [])
                if not nbest:
                    logger.info("AzureSpeechService: STT completed with empty transcription.")
                    return []
                    
                best_match = nbest[0]
                words_raw = best_match.get("Words", [])
                
                word_timings = []
                for w in words_raw:
                    # Offset and Duration are in ticks (100ns)
                    offset_sec = w.get("Offset", 0) / 10000000.0
                    duration_sec = w.get("Duration", 0) / 10000000.0
                    word_timings.append({
                        "word": w.get("Word", ""),
                        "startTime": offset_sec,
                        "endTime": offset_sec + duration_sec
                    })
                    
                logger.info(f"AzureSpeechService: STT generation completed. Extracted {len(word_timings)} words.")
                return word_timings
                
            elif result.reason == speechsdk.ResultReason.NoMatch:
                logger.info("AzureSpeechService: STT completed. No speech detected.")
                return []
                
            elif result.reason == speechsdk.ResultReason.Canceled:
                cancel_details = speechsdk.CancellationDetails(result)
                err_msg = cancel_details.error_details or "Speech recognition canceled."
                
                # Determine state/category
                state = "Speech service unavailable"
                err_msg_lower = err_msg.lower()
                
                if "rate limit" in err_msg_lower or "too many requests" in err_msg_lower or "429" in err_msg_lower or "quota" in err_msg_lower:
                    state = "Azure quota exceeded"
                elif cancel_details.error_code == speechsdk.CancellationErrorCode.ConnectionFailure or "connection" in err_msg_lower or "dns" in err_msg_lower or "network" in err_msg_lower or "resolv" in err_msg_lower or "host" in err_msg_lower:
                    state = "Network connection failed"
                elif cancel_details.error_code == speechsdk.CancellationErrorCode.AuthenticationFailure or "auth" in err_msg_lower or "401" in err_msg_lower or "unauthorized" in err_msg_lower or "key" in err_msg_lower or "region" in err_msg_lower:
                    if "subscription" in err_msg_lower or "key" in err_msg_lower:
                        state = "Invalid subscription key"
                    elif "region" in err_msg_lower or "location" in err_msg_lower:
                        state = "Invalid region"
                    else:
                        state = "Authentication Failure"
                elif "unavailable" in err_msg_lower or "503" in err_msg_lower:
                    state = "Speech service unavailable"
                
                # Parse HTTP status if available
                http_status = None
                status_match = re.search(r'\b(401|403|429|503|500|400)\b', err_msg)
                if status_match:
                    http_status = int(status_match.group(1))

                # Log the COMPLETE Azure cancellation details & traceback
                tb = traceback.format_exc()
                logger.error(
                    "AzureSpeechService: Complete Recognition Cancellation Exception:\n"
                    f"  Cancellation Reason: {cancel_details.reason}\n"
                    f"  Cancellation Error Code: {cancel_details.error_code}\n"
                    f"  Azure Error Details: {err_msg}\n"
                    f"  HTTP Status: {http_status}\n"
                    f"  Traceback:\n{tb}"
                )
                
                raise AzureSpeechError(err_msg, state)
            else:
                raise AzureSpeechError("Unknown recognition failure.", "Speech service unavailable")
                
        except AzureSpeechError:
            raise
        except Exception as e:
            err_msg = str(e)
            tb = traceback.format_exc()
            logger.error(
                "AzureSpeechService: Speech recognition failed unexpectedly:\n"
                f"  Details: {err_msg}\n"
                f"  Traceback:\n{tb}"
            )
            state = "Speech service unavailable"
            err_msg_lower = err_msg.lower()
            if "host" in err_msg_lower or "connect" in err_msg_lower or "network" in err_msg_lower or "dns" in err_msg_lower:
                state = "Network connection failed"
            elif "auth" in err_msg_lower or "key" in err_msg_lower or "unauthorized" in err_msg_lower:
                state = "Authentication Failure"
            raise AzureSpeechError(err_msg, state)
