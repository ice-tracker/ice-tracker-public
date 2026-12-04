"use client";

import Link from "next/link";
import Taskbar from "@/components/taskbar/Taskbar";
import FormComponent from "../../components/forms/FormComponent";
import { useState } from "react";
import SightingFormComponent from "../../components/forms/SightingFormComponent";
import BulkUploadComponent from "../../components/forms/BulkUploadComponent";
import { useUser } from "@clerk/nextjs";

const formSection =
  "flex flex-col items-center rounded-lg bg-surface-subtle p-8 shadow-[0_4px_8px_rgba(0,0,0,0.1)] max-md:p-4";

// Wrap and shrink on mobile; the min width stops them getting too small.
function switchButton(active: boolean) {
  return `min-w-37.5 flex-[1_1_0%] cursor-pointer rounded-lg border-2 border-brand-primary px-4 py-2 text-center text-xl font-bold transition-colors duration-300 ease-[ease] hover:bg-white hover:text-brand-primary max-md:flex-[1_1_100%] max-md:text-[1.1rem] ${
    active ? "bg-white text-brand-primary" : "bg-brand-primary text-white"
  }`;
}

export default function FormPage() {
  const [currentForm, setCurrentForm] = useState("sighting");
  const [showBulk, setShowBulk] = useState(false);
  const { isSignedIn } = useUser();

  return (
    <>
      <div>
        <Taskbar />
        {isSignedIn ? (
          <section className={formSection}>
            <div className="mb-8 flex flex-wrap justify-center gap-4">
              <button
                className={switchButton(currentForm === "sighting")}
                onClick={() => setCurrentForm("sighting")}
              >
                ICE <br/> Sighting Form
              </button>
              <button
                className={switchButton(currentForm === "verified")}
                onClick={() => setCurrentForm("verified")}
              >
                Verified <br/> ICE Arrest
              </button>
              <button
                className={switchButton(currentForm === "bulk")}
                onClick={() => setCurrentForm("bulk")}
              >
                Bulk <br/> Upload
              </button>
              <a
                href="https://docs.google.com/forms/d/e/1FAIpQLSfjWmp4P0-_3HdnY2LBQEolPc7_do3zGRU8J7Q1u6cM0PxXkw/viewform?usp=header"
                target="_blank"
                rel="noopener noreferrer"
                className={`${switchButton(false)} flex justify-center text-center`}
              >
                <div className= {`flex items-center justify-center `}>
                  Send <br/> Feedback
                </div>
              </a>
            </div>
            <div className="w-full">
            {currentForm === "sighting" && <SightingFormComponent />}
            {currentForm === "verified" && <FormComponent />}
            {currentForm === "bulk" && <BulkUploadComponent />}
            </div>
          </section>
        ) : (
          <>
            <section className={formSection}>
              <h1 className="mb-8 text-center text-5xl font-bold text-brand-primary max-md:text-[2rem]">ICE Sighting Report Form</h1>
              <div className="w-full">
                <SightingFormComponent />
              </div>
            </section>
            <h1 className={formSection}>
              You are signed out.
              <div>
                <Link href="/sign-in" className="text-link underline">
                  Sign in here
                </Link>{" "}
                to access the verified report forms.
              </div>
              <div>
                <Link href="/signup" className="text-link underline">
                  Sign up here
                </Link>{" "}
                if you have not activated your account.
              </div>
            </h1>
          </>
        )}
      </div>
    </>
  );
}
