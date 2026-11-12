import { useCallback, useEffect, useRef, useState } from "react";

import { Mic, MicOff, Phone, PhoneOff, SwitchCamera, Video, VideoOff } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { ensureNotificationPermission, showBrowserNotification, startRingtone } from "@/lib/notify";

import { UserAvatar } from "./user-avatar";

export type CallMode = "audio" | "video";

interface CallPanelProps {
  chatId: string;
  myId: string;
  myName: string;
  peerId: string | null;
  peerName: string;
  peerAvatar: string | null;
  /** Set to start an outgoing call; cleared by onClosed. */
  start: CallMode | null;
  onClosed: () => void;
}

type Phase = "idle" | "outgoing" | "incoming" | "active";

const ICE = {
  iceServers: [{ urls: ["stun:stun.l.google.com:19302"] }],
};

/** Human-readable reason a call could not open the requested devices. */
type MediaProblem = { title: string; detail: string } | null;

function formatCallDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function describeMediaError(err: unknown, wanted: CallMode): MediaProblem {
  const name = (err as { name?: string } | null)?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return {
      title: "Permission needed",
      detail:
        wanted === "video"
          ? "Allow camera and microphone access in your browser's address bar, then try again."
          : "Allow microphone access in your browser's address bar, then try again.",
    };
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return {
      title: "No device found",
      detail:
        wanted === "video"
          ? "No camera was detected on this device."
          : "No microphone was detected on this device.",
    };
  }
  if (name === "NotReadableError") {
    return {
      title: "Device is busy",
      detail: "Another app is using your camera or microphone. Close it and retry.",
    };
  }
  return {
    title: "Call unavailable",
    detail: "Your camera or microphone could not be started.",
  };
}

/**
 * Pre-flight checks before touching getUserMedia so the first attempt either
 * works or explains itself: secure context, API support, and any permission
 * the browser has already denied.
 */
async function precheckPermissions(wanted: CallMode): Promise<MediaProblem> {
  if (typeof window === "undefined") return null;
  if (!window.isSecureContext) {
    return {
      title: "Secure connection required",
      detail: "Browsers only allow calls on https. Open the app over a secure link and try again.",
    };
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      title: "Calls not supported",
      detail: "This browser cannot access your microphone or camera.",
    };
  }
  try {
    const perms = navigator.permissions as
      (Permissions & { query: Permissions["query"] }) | undefined;
    if (perms?.query) {
      const mic = await perms.query({ name: "microphone" as PermissionName }).catch(() => null);
      if (mic?.state === "denied") {
        return {
          title: "Microphone blocked",
          detail:
            "Microphone access is blocked for this site. Allow it from the icon in your browser's address bar, then try again.",
        };
      }
      if (wanted === "video") {
        const cam = await perms.query({ name: "camera" as PermissionName }).catch(() => null);
        if (cam?.state === "denied") {
          return {
            title: "Camera blocked",
            detail:
              "Camera access is blocked for this site. Allow it from your browser's address bar, or continue as a voice call.",
          };
        }
      }
    }
  } catch {
    // Permissions API unavailable — getUserMedia will prompt instead.
  }
  return null;
}

/** Peer-to-peer voice / video calling with realtime signalling. */
export function CallPanel({
  chatId,
  myId,
  myName,
  peerId,
  peerName,
  peerAvatar,
  start,
  onClosed,
}: CallPanelProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [mode, setMode] = useState<CallMode>("audio");
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [callerName, setCallerName] = useState(peerName);
  const [problem, setProblem] = useState<MediaProblem>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState<string>("");
  const [micId, setMicId] = useState<string>("");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [callDurationSeconds, setCallDurationSeconds] = useState(0);

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingOffer = useRef<RTCSessionDescriptionInit | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const channelReadyRef = useRef<Promise<void>>(Promise.resolve());
  const callIdRef = useRef<string | null>(null);
  const isCallerRef = useRef(false);
  const connectedAtRef = useRef<string | null>(null);
  const finalizedRef = useRef(false);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const offerRetryTimersRef = useRef<number[]>([]);

  const send = useCallback((event: string, payload: unknown) => {
    void channelRef.current?.send({ type: "broadcast", event, payload });
  }, []);

  useEffect(() => {
    const local = localStreamRef.current;
    if (localVideoRef.current && local) {
      localVideoRef.current.srcObject = local;
      void localVideoRef.current.play().catch(() => undefined);
    }
    const remote = remoteStreamRef.current;
    if (remoteVideoRef.current && remote) {
      remoteVideoRef.current.srcObject = remote;
      void remoteVideoRef.current.play().catch(() => undefined);
    }
    if (remoteAudioRef.current && remote) {
      remoteAudioRef.current.srcObject = remote;
      void remoteAudioRef.current.play().catch(() => undefined);
    }
  }, [mode, phase]);

  const clearOfferRetries = useCallback(() => {
    offerRetryTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    offerRetryTimersRef.current = [];
  }, []);

  useEffect(() => {
    if (phase !== "active" || !connectedAtRef.current) {
      setCallDurationSeconds(0);
      return;
    }

    const updateDuration = () => {
      const connectedAt = connectedAtRef.current;
      if (connectedAt) {
        setCallDurationSeconds(
          Math.max(0, Math.floor((Date.now() - new Date(connectedAt).getTime()) / 1000)),
        );
      }
    };
    updateDuration();
    const timer = window.setInterval(updateDuration, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  // Ring while a call is pending: two-tone for incoming, ringback for outgoing.
  useEffect(() => {
    if (problem) return;
    if (phase !== "incoming" && phase !== "outgoing") return;
    if (localStorage.getItem("ping:sounds") === "off") return;
    const stop = startRingtone(phase === "incoming" ? "incoming" : "outgoing");
    return stop;
  }, [phase, problem]);

  const refreshDevices = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setCameras(list.filter((d) => d.kind === "videoinput"));
      setMics(list.filter((d) => d.kind === "audioinput"));
    } catch {
      // Enumeration is best-effort.
    }
  }, []);

  const recordCall = useCallback(
    async (callType: CallMode) => {
      if (callIdRef.current) return true;
      const { data, error } = await supabase
        .from("call_history")
        .insert({
          chat_id: chatId,
          caller_id: myId,
          call_type: callType,
          status: "ringing",
          started_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (error) {
        toast.error(`Could not save call history: ${error.message}`);
        return true;
      }
      callIdRef.current = data.id;
      isCallerRef.current = true;
      return true;
    },
    [chatId, myId],
  );

  const markConnected = useCallback(
    async (connectedAt = new Date().toISOString()) => {
      const callId = callIdRef.current;
      if (!callId || connectedAtRef.current) return;
      connectedAtRef.current = connectedAt;
      setCallDurationSeconds(0);
      send("call:connected", { from: myId, callId, connectedAt });
      if (isCallerRef.current) {
        const { error } = await supabase
          .from("call_history")
          .update({ status: "answered" })
          .eq("id", callId);
        if (error) toast.error(`Could not update call history: ${error.message}`);
      }
    },
    [myId, send],
  );

  const finalizeCall = useCallback(
    async (status: "completed" | "missed" | "rejected" | "cancelled" | "failed") => {
      const callId = callIdRef.current;
      if (!callId || finalizedRef.current) return;
      finalizedRef.current = true;
      if (!isCallerRef.current) return;
      const endedAt = new Date();
      const connectedAt = connectedAtRef.current ? new Date(connectedAtRef.current) : null;
      const duration = connectedAt
        ? Math.max(0, Math.floor((endedAt.getTime() - connectedAt.getTime()) / 1000))
        : 0;
      const persistedStatus =
        status === "rejected" ? "declined" : status === "cancelled" ? "missed" : status;
      setCallDurationSeconds(duration);
      const { error } = await supabase
        .from("call_history")
        .update({
          status: persistedStatus,
          ended_at: endedAt.toISOString(),
          duration_seconds: duration,
        })
        .eq("id", callId);
      if (error) toast.error(`Could not save call result: ${error.message}`);
    },
    [],
  );

  const cleanup = useCallback(() => {
    clearOfferRetries();
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    pendingOffer.current = null;
    pendingIceRef.current = [];
    setPhase("idle");
    setMuted(false);
    setCamOff(false);
    setCallDurationSeconds(0);
    setProblem(null);
    onClosed();
  }, [clearOfferRetries, onClosed]);

  const hangUp = useCallback(() => {
    const status =
      phase === "active" ? "completed" : phase === "incoming" ? "rejected" : "cancelled";
    send("call:end", { from: myId, callId: callIdRef.current, status });
    void finalizeCall(status);
    cleanup();
  }, [cleanup, finalizeCall, myId, phase, send]);

  const createPeer = useCallback(
    (stream: MediaStream) => {
      const pc = new RTCPeerConnection(ICE);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      pc.onicecandidate = (e) => {
        if (e.candidate) send("call:ice", { from: myId, candidate: e.candidate });
      };
      pc.ontrack = (e) => {
        const remote = e.streams[0] ?? remoteStreamRef.current ?? new MediaStream();
        remoteStreamRef.current = remote;
        if (!remote.getTracks().some((track) => track.id === e.track.id)) {
          remote.addTrack(e.track);
        }
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remote;
          void remoteVideoRef.current.play().catch(() => undefined);
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remote;
          void remoteAudioRef.current.play().catch(() => undefined);
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
          void finalizeCall("failed");
          cleanup();
        }
      };
      pcRef.current = pc;
      return pc;
    },
    [cleanup, finalizeCall, myId, send],
  );

  /**
   * Opens the requested devices. Falls back to audio-only when a video call is
   * asked for but no camera can be opened, so the call still connects.
   */
  const getMedia = useCallback(
    async (wanted: CallMode): Promise<{ stream: MediaStream; mode: CallMode }> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error("unsupported"), { name: "NotFoundError" });
      }
      const audio: MediaTrackConstraints | boolean = micId ? { deviceId: { exact: micId } } : true;
      const video: MediaTrackConstraints = cameraId
        ? { deviceId: { exact: cameraId } }
        : { facingMode: facing };

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio,
          video: wanted === "video" ? video : false,
        });
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        void refreshDevices();
        return { stream, mode: wanted };
      } catch (err) {
        const name = (err as { name?: string }).name ?? "";
        // Camera missing/blocked but mic may still work → degrade to voice call.
        if (
          wanted === "video" &&
          (name === "NotFoundError" ||
            name === "OverconstrainedError" ||
            name === "NotReadableError" ||
            name === "NotAllowedError")
        ) {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({
              audio,
              video: false,
            });
            localStreamRef.current = stream;
            toast("Camera unavailable — continuing as a voice call");
            setMode("audio");
            void refreshDevices();
            return { stream, mode: "audio" };
          } catch {
            throw err;
          }
        }
        throw err;
      }
    },
    [cameraId, facing, micId, refreshDevices],
  );

  /** Swap the outgoing video track to another camera / the other side. */
  const switchCamera = useCallback(
    async (opts: { deviceId?: string; facingMode?: "user" | "environment" }) => {
      const pc = pcRef.current;
      if (!localStreamRef.current) return;
      try {
        const next = await navigator.mediaDevices.getUserMedia({
          video: opts.deviceId
            ? { deviceId: { exact: opts.deviceId } }
            : { facingMode: opts.facingMode ?? facing },
          audio: false,
        });
        const track = next.getVideoTracks()[0];
        if (!track) return;
        const old = localStreamRef.current.getVideoTracks()[0];
        if (old) {
          localStreamRef.current.removeTrack(old);
          old.stop();
        }
        localStreamRef.current.addTrack(track);
        const sender = pc?.getSenders().find((s) => s.track?.kind === "video");
        if (sender) await sender.replaceTrack(track);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
        setCamOff(false);
      } catch {
        toast.error("Could not switch camera");
      }
    },
    [facing],
  );

  // Signalling channel (always listening while the chat is open).
  useEffect(() => {
    const channel = supabase
      .channel(`call:${chatId}`, {
        config: { private: true, broadcast: { self: false } },
      })
      .on("broadcast", { event: "call:offer" }, ({ payload }) => {
        const p = payload as {
          from: string;
          callId: string;
          name: string;
          mode: CallMode;
          sdp: RTCSessionDescriptionInit;
        };
        if (p.from === myId || pcRef.current || pendingOffer.current) return;
        callIdRef.current = p.callId;
        isCallerRef.current = false;
        finalizedRef.current = false;
        connectedAtRef.current = null;
        isCallerRef.current = false;
        pendingOffer.current = p.sdp;
        setMode(p.mode);
        setCallerName(p.name);
        setPhase("incoming");
        showBrowserNotification(
          `Incoming ${p.mode === "video" ? "video" : "voice"} call`,
          `${p.name} is calling you on Ping`,
          () => window.focus(),
        );
      })
      .on("broadcast", { event: "call:answer" }, ({ payload }) => {
        const p = payload as { from: string; sdp: RTCSessionDescriptionInit };
        const pc = pcRef.current;
        if (p.from === myId || !pc) return;
        void pc
          .setRemoteDescription(new RTCSessionDescription(p.sdp))
          .then(() => {
            clearOfferRetries();
            const pending = pendingIceRef.current.splice(0);
            return Promise.all(
              pending.map(async (candidate) => {
                try {
                  await pc.addIceCandidate(new RTCIceCandidate(candidate));
                } catch {
                  pendingIceRef.current.push(candidate);
                }
              }),
            );
          })
          .then(() => {
            setPhase("active");
            void markConnected();
          });
      })
      .on("broadcast", { event: "call:connected" }, ({ payload }) => {
        const p = payload as { from: string; callId: string; connectedAt: string };
        if (p.from === myId || p.callId !== callIdRef.current || connectedAtRef.current) {
          return;
        }
        connectedAtRef.current = p.connectedAt;
        setCallDurationSeconds(0);
        setPhase("active");
      })
      .on("broadcast", { event: "call:ice" }, ({ payload }) => {
        const p = payload as { from: string; candidate: RTCIceCandidateInit };
        if (p.from === myId) return;
        if (!pcRef.current) {
          pendingIceRef.current.push(p.candidate);
          return;
        }
        if (!pcRef.current.remoteDescription) {
          pendingIceRef.current.push(p.candidate);
          return;
        }
        void pcRef.current.addIceCandidate(new RTCIceCandidate(p.candidate)).catch(() => {
          pendingIceRef.current.push(p.candidate);
        });
      })
      .on("broadcast", { event: "call:end" }, ({ payload }) => {
        const p = payload as {
          from: string;
          callId: string | null;
          status?: "completed" | "missed" | "rejected" | "cancelled" | "failed";
        };
        if (p.from === myId) return;
        if (pcRef.current || pendingOffer.current) {
          toast("Call ended");
          if (p.callId === callIdRef.current) {
            void finalizeCall(p.status ?? "completed");
          }
          cleanup();
        }
      });
    channelRef.current = channel;
    let active = true;
    let resolveReady!: () => void;
    let rejectReady!: (reason?: unknown) => void;
    channelReadyRef.current = new Promise((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });
    // Private channels must receive the current token before subscribing.
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data.session) supabase.realtime.setAuth(data.session.access_token);
        if (active) {
          channel.subscribe((status) => {
            if (status === "SUBSCRIBED") resolveReady();
            if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
              rejectReady(new Error(`Call channel ${status.toLowerCase()}`));
            }
          });
        }
      })
      .catch((error: unknown) => {
        if (active) rejectReady(error);
      });

    return () => {
      active = false;
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [chatId, clearOfferRetries, cleanup, finalizeCall, markConnected, myId]);

  const beginOutgoing = useCallback(
    async (wanted: CallMode) => {
      setProblem(null);
      setPhase("outgoing");
      callIdRef.current = null;
      connectedAtRef.current = null;
      finalizedRef.current = false;
      try {
        await channelReadyRef.current;
      } catch {
        setProblem({
          title: "Call connection unavailable",
          detail: "Ping could not connect the call channel. Check your connection and try again.",
        });
        return;
      }
      if (!(await recordCall(wanted))) {
        setProblem({
          title: "Call unavailable",
          detail: "Ping could not save this call. Please try again.",
        });
        return;
      }
      const blocked = await precheckPermissions(wanted);
      if (blocked) {
        setProblem(blocked);
        await finalizeCall("failed");
        return;
      }
      void ensureNotificationPermission();
      try {
        const { stream, mode: actual } = await getMedia(wanted);
        if (actual !== wanted && callIdRef.current) {
          const { error } = await supabase
            .from("call_history")
            .update({ call_type: actual })
            .eq("id", callIdRef.current);
          if (error) toast.error(`Could not update call type: ${error.message}`);
        }
        const pc = createPeer(stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        const offerPayload = {
          from: myId,
          callId: callIdRef.current,
          name: myName,
          mode: actual,
          sdp: offer,
        };
        send("call:offer", offerPayload);
        clearOfferRetries();
        offerRetryTimersRef.current = [500, 1500, 3000].map((delay) =>
          window.setTimeout(() => send("call:offer", offerPayload), delay),
        );
      } catch (err) {
        setProblem(describeMediaError(err, wanted));
        await finalizeCall("failed");
      }
    },
    [clearOfferRetries, createPeer, finalizeCall, getMedia, myId, myName, recordCall, send],
  );

  // Begin an outgoing call when requested by the header buttons.
  useEffect(() => {
    if (!start || phase !== "idle") return;
    setMode(start);
    void beginOutgoing(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  useEffect(() => {
    if (phase !== "incoming" && phase !== "outgoing") return;
    const timer = window.setTimeout(() => {
      send("call:end", { from: myId, callId: callIdRef.current, status: "missed" });
      void finalizeCall("missed");
      cleanup();
    }, 30_000);
    return () => window.clearTimeout(timer);
  }, [cleanup, finalizeCall, myId, phase, send]);

  async function acceptCall() {
    const offer = pendingOffer.current;
    if (!offer) return;
    setProblem(null);
    const blocked = await precheckPermissions(mode);
    if (blocked) {
      setProblem(blocked);
      await finalizeCall("rejected");
      return;
    }
    try {
      const { stream } = await getMedia(mode);
      const pc = createPeer(stream);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const pending = pendingIceRef.current.splice(0);
      await Promise.all(
        pending.map(async (candidate) => {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch {
            pendingIceRef.current.push(candidate);
          }
        }),
      );
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      send("call:answer", { from: myId, sdp: answer });
      await markConnected();
      pendingOffer.current = null;
      setPhase("active");
    } catch (err) {
      setProblem(describeMediaError(err, mode));
      await finalizeCall("failed");
    }
  }

  function toggleMute() {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMuted(!track.enabled);
  }

  function toggleCam() {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCamOff(!track.enabled);
  }

  if (phase === "idle") return null;

  const showVideo = mode === "video" && phase === "active";
  const canSwitch = mode === "video" && localStreamRef.current !== null;

  // Incoming call: compact ringing modal with accept / decline.
  if (phase === "incoming" && !problem) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Incoming ${mode === "video" ? "video" : "voice"} call from ${callerName}`}
        className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm"
      >
        <div className="w-full max-w-sm rounded-2xl border bg-panel p-6 text-center shadow-2xl">
          <div className="relative mx-auto w-fit">
            <span className="absolute inset-0 animate-ping rounded-full bg-primary/25" />
            <UserAvatar path={peerAvatar} name={callerName} className="relative h-24 w-24" />
          </div>
          <p className="mt-4 text-xl font-semibold">{callerName}</p>
          <p className="text-sm text-muted-foreground">
            Incoming {mode === "video" ? "video" : "voice"} call…
          </p>

          <div className="mt-6 flex items-center justify-center gap-8">
            <div className="flex flex-col items-center gap-2">
              <Button
                size="icon"
                variant="destructive"
                className="h-14 w-14 rounded-2xl"
                aria-label="Decline call"
                onClick={hangUp}
              >
                <PhoneOff className="h-6 w-6" />
              </Button>
              <span className="text-xs text-muted-foreground">Decline</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Button
                size="icon"
                variant="brand"
                className="h-14 w-14 rounded-2xl"
                aria-label="Accept call"
                onClick={() => void acceptCall()}
              >
                {mode === "video" ? <Video className="h-6 w-6" /> : <Phone className="h-6 w-6" />}
              </Button>
              <span className="text-xs text-muted-foreground">Accept</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-background/95 backdrop-blur-sm">
      <audio ref={remoteAudioRef} autoPlay className="hidden" />

      <div className="flex w-full flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        {problem ? (
          <div className="max-w-sm space-y-3">
            <VideoOff className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="text-xl font-semibold">{problem.title}</p>
            <p className="text-sm text-muted-foreground">{problem.detail}</p>
            <div className="flex justify-center gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setProblem(null);
                  void beginOutgoing(mode);
                }}
              >
                Try again
              </Button>
              {mode === "video" ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setProblem(null);
                    setMode("audio");
                    void beginOutgoing("audio");
                  }}
                >
                  Voice call instead
                </Button>
              ) : null}
              <Button variant="destructive" onClick={cleanup}>
                Close
              </Button>
            </div>
          </div>
        ) : showVideo ? (
          <div className="relative h-full w-full max-w-3xl">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full rounded-2xl bg-muted object-cover"
            />
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="absolute right-3 bottom-3 h-40 w-28 rounded-xl border object-cover shadow-lg"
            />
            {phase === "active" ? (
              <p className="absolute left-3 top-3 rounded-full bg-background/80 px-3 py-1 text-sm font-medium tabular-nums text-primary">
                {formatCallDuration(callDurationSeconds)}
              </p>
            ) : null}
          </div>
        ) : (
          <>
            <UserAvatar path={peerAvatar} name={callerName} className="h-28 w-28" />
            <div>
              <p className="text-2xl font-semibold">{callerName}</p>
              <p className="text-sm text-muted-foreground">
                {phase === "outgoing"
                  ? `Ringing… ${mode === "video" ? "video call" : "voice call"}`
                  : phase === "incoming"
                    ? `Incoming ${mode === "video" ? "video" : "voice"} call`
                    : "Connected"}
              </p>
              {phase === "active" ? (
                <p className="mt-1 text-sm font-medium tabular-nums text-primary">
                  {formatCallDuration(callDurationSeconds)}
                </p>
              ) : null}
            </div>
            {mode === "video" ? (
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className="h-40 w-28 rounded-xl border object-cover"
              />
            ) : null}
          </>
        )}

        {!problem && phase !== "incoming" ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {mode === "video" && cameras.length > 1 ? (
              <Select
                value={cameraId}
                onValueChange={(v) => {
                  setCameraId(v);
                  void switchCamera({ deviceId: v });
                }}
              >
                <SelectTrigger className="w-56" aria-label="Camera">
                  <SelectValue placeholder="Camera" />
                </SelectTrigger>
                <SelectContent>
                  {cameras.map((d, i) => (
                    <SelectItem key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            {mics.length > 1 ? (
              <Select
                value={micId}
                onValueChange={(v) => {
                  setMicId(v);
                  toast("Microphone applies to your next call");
                }}
              >
                <SelectTrigger className="w-56" aria-label="Microphone">
                  <SelectValue placeholder="Microphone" />
                </SelectTrigger>
                <SelectContent>
                  {mics.map((d, i) => (
                    <SelectItem key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Microphone ${i + 1}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-4 pb-10">
        {phase === "incoming" ? (
          <>
            <Button
              size="icon"
              variant="destructive"
              className="h-14 w-14 rounded-2xl"
              aria-label="Decline call"
              onClick={hangUp}
            >
              <PhoneOff className="h-6 w-6" />
            </Button>
            <Button
              size="icon"
              variant="brand"
              className="h-14 w-14 rounded-2xl"
              aria-label="Accept call"
              onClick={() => void acceptCall()}
            >
              {mode === "video" ? <Video className="h-6 w-6" /> : <Phone className="h-6 w-6" />}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="icon"
              variant="secondary"
              className="h-14 w-14 rounded-2xl"
              aria-label={muted ? "Unmute" : "Mute"}
              onClick={toggleMute}
            >
              {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </Button>
            {mode === "video" ? (
              <Button
                size="icon"
                variant="secondary"
                className="h-14 w-14 rounded-2xl"
                aria-label={camOff ? "Turn camera on" : "Turn camera off"}
                onClick={toggleCam}
              >
                {camOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
              </Button>
            ) : null}
            {canSwitch ? (
              <Button
                size="icon"
                variant="secondary"
                className="h-14 w-14 rounded-2xl"
                aria-label="Switch camera"
                onClick={() => {
                  const next = facing === "user" ? "environment" : "user";
                  setFacing(next);
                  setCameraId("");
                  void switchCamera({ facingMode: next });
                }}
              >
                <SwitchCamera className="h-5 w-5" />
              </Button>
            ) : null}
            <Button
              size="icon"
              variant="destructive"
              className="h-16 w-16 rounded-2xl"
              aria-label="End call"
              onClick={hangUp}
            >
              <PhoneOff className="h-6 w-6" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
