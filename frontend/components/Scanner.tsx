import { useEffect, useRef, useState } from "react";
import { Camera, QrCode, ScanLine, X } from "lucide-react";
import jsQR from "jsqr";
import { Dialog, Field, FormError, PageHeading } from "./ui";
import { parsePaymentQR } from "@/lib/domain";
import type { FlowOptions } from "@/lib/domain";

export function Scanner({
  onClose,
  onPayment,
}: {
  onClose: () => void;
  onPayment: (options: FlowOptions) => void;
}) {
  const [code, setCode] = useState("");
  const [camera, setCamera] = useState(false);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const request = useRef(0);
  const mounted = useRef(true);
  function stop() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    cancelAnimationFrame(request.current);
    setCamera(false);
  }
  function read(payload: string) {
    try {
      const details = parsePaymentQR(payload);
      stop();
      onPayment(details);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this code.");
      return false;
    }
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stream.current?.getTracks().forEach((t) => t.stop());
      cancelAnimationFrame(request.current);
    };
  }, []);
  useEffect(() => {
    if (!camera || !video.current || !stream.current) return;
    const element = video.current;
    element.srcObject = stream.current;
    element.play().catch(() => {
      setError("The camera could not start. Use a merchant code instead.");
      stop();
    });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    function scan() {
      if (!mounted.current) return;
      if (element.readyState >= 2 && context && element.videoWidth) {
        canvas.width = Math.min(element.videoWidth, 640);
        canvas.height = Math.round(
          (element.videoHeight * canvas.width) / element.videoWidth,
        );
        context.drawImage(element, 0, 0, canvas.width, canvas.height);
        const frame = context.getImageData(0, 0, canvas.width, canvas.height);
        const result = jsQR(frame.data, frame.width, frame.height, {
          inversionAttempts: "dontInvert",
        });
        if (result && read(result.data)) return;
      }
      request.current = requestAnimationFrame(scan);
    }
    request.current = requestAnimationFrame(scan);
    return () => cancelAnimationFrame(request.current);
    // The camera session owns this scan loop until it is stopped or unmounted.
  }, [camera]);
  async function start() {
    setError("");
    setStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error(
          "Camera access needs HTTPS or localhost. You can use the sample QR or a merchant code.",
        );
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!mounted.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      setCamera(true);
    } catch {
      if (mounted.current)
        setError(
          "Camera unavailable or permission declined. Try the sample QR or enter a merchant code.",
        );
    } finally {
      if (mounted.current) setStarting(false);
    }
  }
  return (
    <Dialog full title="Scan to pay" onClose={onClose}>
      <div className="flow-scroll">
        <PageHeading
          title="Scan to pay"
          subtitle="Point your camera at a Zagpay merchant QR code."
          onBack={onClose}
        />
        <div className="scanner-body">
          <div className={"scanner-frame " + (camera ? "scanner-live" : "")}>
            {camera ? (
              <>
                <video
                  ref={video}
                  playsInline
                  muted
                  aria-label="QR camera preview"
                />
                <button
                  className="stop-camera"
                  aria-label="Stop camera"
                  onClick={stop}
                >
                  <X size={20} />
                </button>
              </>
            ) : (
              <>
                <div className="qr-art">
                  <QrCode size={126} strokeWidth={1.2} />
                  <span className="scan-line" />
                </div>
                <span>Align the QR code here</span>
              </>
            )}
            <i />
            <i />
            <i />
            <i />
          </div>
          <button
            className="primary"
            disabled={starting || camera}
            onClick={start}
          >
            <Camera size={18} />
            {starting
              ? "Opening camera…"
              : camera
                ? "Camera is scanning…"
                : "Open camera"}
          </button>
          <div className="or-divider">
            <span>or use a merchant code</span>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setError("");
              read(code);
            }}
          >
            <Field
              label="Merchant code or Zagpay QR text"
              placeholder="e.g. ZAG-CAMPUS"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <FormError message={error} />
            <button className="secondary" type="submit">
              Find merchant
            </button>
          </form>
          <button className="sample-qr" onClick={() => read("ZAG-CAMPUS")}>
            <span>
              <ScanLine size={23} />
            </span>
            <div>
              <strong>Try a sample payment</strong>
              <small>Campus Café · GH₵ 25.00</small>
            </div>
            <span className="sample-try">Try</span>
          </button>
          <p className="small-note">
            All QR payments use the sandbox card and your transaction PIN.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
