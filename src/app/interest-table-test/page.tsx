"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSignUp } from "@clerk/nextjs";
import Taskbar from "@/components/taskbar/Taskbar";
import Link from "next/link";
import "../../components/forms/POITableComponent"
import FlockTableComponent from "../../components/forms/FlockTableComponent";

export default function AboutUs() {
  return (
    <>
      <Taskbar />
      <div className="mx-auto my-5 flex h-full w-[80%] flex-col items-center justify-center max-md:w-[95%]">
        <div className="m-5 p-5 max-md:m-2.5 max-md:p-2.5">
          <h2 className="mb-8 text-center text-[4rem] font-bold text-brand-primary max-md:text-[2.5rem]">This is a testing page for uploading places of interest for now. You should not see this usually.</h2>
          <h2 className="flex min-w-32 items-center justify-center rounded-[5rem] px-0 pt-[15px] pb-20 text-left text-2xl font-bold text-brand-primary transition-all duration-300 ease-[ease] max-md:rounded-[2rem] max-md:px-4 max-md:py-8 max-md:text-[1.2rem]">
            <div>
                 <FlockTableComponent/>
          </div>
          </h2>
        </div>
      </div>
    </>
  );
}