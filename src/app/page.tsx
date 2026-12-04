"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Taskbar from "../components/taskbar/Taskbar";
import "@/app/globals.css";
import MapSection from "../components/map/MapSection";
import HomePage from "@/components/HomePage";
import HotlineBar from "@/components/taskbar/HotlineBar";

function HomeContent() {
  const [showHomePage, setShowHomePage] = useState<boolean>(false);
  const searchParams = useSearchParams();
  const pointId = searchParams.get("point");
  const poiId = searchParams.get("poi");
  const cameraId = searchParams.get("camera");

  useEffect(() => {
    // Don't show homepage if any selection parameter is present
    if (pointId || poiId || cameraId) {
      setShowHomePage(false);
      return;
    }

    if (!sessionStorage.getItem("hasVisited")) {
      setShowHomePage(true);
      sessionStorage.setItem("hasVisited", "true");
    }
  }, [pointId, poiId, cameraId]);

  const handleClose = () => {
    setShowHomePage(false);
  };

  return (
    <div className="fixed h-screen max-h-screen w-screen overflow-hidden overscroll-none">
      <div className="flex h-screen max-h-screen flex-col overflow-hidden">
        <Taskbar />
        <div className="flex-1 bg-surface-warm">
          <MapSection
            autoSelectPointId={pointId ? parseInt(pointId) : undefined}
            autoSelectPOIId={poiId ? parseInt(poiId) : undefined}
            autoSelectFlockCameraId={cameraId ? parseInt(cameraId) : undefined}
          />
        </div>
      </div>
      {showHomePage && (
        // Centred dialog on desktop; a bottom sheet below 1025px.
        <div className="fixed top-0 left-0 z-[10000] flex h-dvh w-screen items-center justify-center bg-[rgba(26,26,26,0.4)] max-lg:items-end">
          <HomePage onClose={handleClose} />
        </div>
      )}
      {!showHomePage && <HotlineBar />}
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <HomeContent />
    </Suspense>
  );
}
