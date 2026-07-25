// Minda_frontend/src/Components/modal/addModal/AddPlantModal.jsx
// import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import { UsePlantName } from "../../../hooks/UsePlantName";
import { useFormik } from "formik";
import { useCompanies } from "../../../hooks/useCompanies";
import { plantValidationSchema } from "../../../Validation/PlantValidation";
import SearchableDropdown from "../../SearchableDropDown/SearchableDropDown";
import { SHIFTS } from "../../../config/shifts";

const AddPlantModal = (
  { openModal, setOpenModal, editTable, viewModal, mode }
) => {
  const { CreatePlantName, UpdatedPLant } = UsePlantName()
  const { AllCompanyData } = useCompanies()
  const isView = mode === "view";
  const title = {
    add: "Add Plant",
    edit: "Update Plant",
    view: "View Details"
  }


  const formik = useFormik({
    initialValues:{
      plant_name: viewModal?.plant_name || editTable?.plant_name || "",
      plant_code: viewModal?.plant_code || editTable?.plant_code || "",
      plant_address: viewModal?.plant_address  || editTable?.plant_address ||"",
      company_id: viewModal?.company?._id || editTable?.company?._id|| "",
      description: viewModal?.description || editTable?.description|| "",
      gst: viewModal?.gst || editTable?.gst|| "",
      shift_count: viewModal?.shift_count ?? editTable?.shift_count ?? 0,
      // custom shift definitions: [{ name, start, end }] (start/end = "HH:MM")
      shifts: Array.isArray(viewModal?.shifts)
        ? viewModal.shifts
        : Array.isArray(editTable?.shifts)
          ? editTable.shifts
          : [],
    },
    enableReinitialize:true,
    validationSchema:plantValidationSchema ,
    onSubmit: (value)=>{
      if(editTable){
        UpdatedPLant.mutate({id:editTable?._id,data:value},{
          onSuccess: ()=>{
            formik.resetForm()
            setOpenModal(false)
          }
        })
      }else{
        CreatePlantName.mutate(value, {
          onSuccess: () => {
            formik.resetForm()
            setOpenModal(false)
          }
        })
      }
    }
  })




 

  // ---- custom shift editor helpers ----
  const shifts = Array.isArray(formik.values.shifts) ? formik.values.shifts : [];
  const runsShifts = shifts.length > 0;
  const setShifts = (next) => {
    formik.setFieldValue("shifts", next);
    formik.setFieldValue("shift_count", next.length); // keep count in sync
  };
  const toggleShifts = (on) =>
    setShifts(
      on
        ? shifts.length
          ? shifts
          : SHIFTS.map((s) => ({ name: s.code, start: s.start, end: s.end })) // seed with A/B/C defaults
        : [],
    );
  const addShift = () =>
    setShifts([
      ...shifts,
      { name: String.fromCharCode(65 + shifts.length), start: "09:00", end: "17:00" },
    ]);
  const updateShift = (i, key, val) =>
    setShifts(shifts.map((s, idx) => (idx === i ? { ...s, [key]: val } : s)));
  const removeShift = (i) => setShifts(shifts.filter((_, idx) => idx !== i));

  return (
    <div className={`${openModal ? "translate-x-0" : "translate-x-full"}
 fixed inset-0 bg-black/40  z-50 flex justify-end`}>

      <div 
        className="absolute inset-0 bg-black/30 "
        onClick={() => { setOpenModal(false); formik.resetForm() }}
      />


      {/* flex-col so the panel can split into a pinned close button and a
          scrolling body. The old p-6 + no overflow meant anything taller than
          the viewport — the shifts table did it — was simply cut off, with the
          submit button below it: a plant with shifts could not be saved at all. */}
      <div className="ml-auto flex h-full w-full max-w-md flex-col bg-white shadow-xl relative animate-slideLeft">

        <button
          className="absolute right-4 top-4 text-gray-600 hover:text-black"
          onClick={() => { setOpenModal(false); formik.resetForm() }}
        >
          <X size={20} />
        </button>

        {/* Everything except the close button scrolls. min-h-0 lets a flex child
            actually shrink below its content so overflow-y can engage. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6">

        <h2 className="text-xl font-semibold mb-6">
          {title[mode]}
        </h2>


       <form onSubmit={formik.handleSubmit} >
          <label className="block mb-4">
            <span className="text-gray-700 font-medium">
              Plant Name{" "}
              {mode !== "view" && <span className="text-red-500">*</span>}
            </span>
            <input
              type="text"
              placeholder="Plant Name"
              value={formik.values.plant_name}
              readOnly={isView}
              className={`mt-2 w-full px-4 py-3 border rounded-lg 
                 border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400
                `}
              onChange={formik.handleChange}
              name="plant_name"
            />
            {formik?.touched.plant_name && formik?.errors?.plant_name && (
              <p className="text-sm text-red-500">{formik?.errors?.plant_name}</p>
            )}
          </label>

          <label className="block mb-4">
            <span className="text-gray-700 font-medium">
              Plant Code{" "}
              {mode !== "view" && <span className="text-red-500">*</span>}
            </span>
            <input
              type="text"
              placeholder="Plant Name"
              value={formik.values.plant_code}
              readOnly={isView}
              className={`mt-2 w-full px-4 py-3 border rounded-lg 
                 border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400
                `}
              onChange={formik.handleChange}
              name="plant_code"
            />
            {formik?.touched.plant_code && formik?.errors?.plant_code && (
              <p className="text-sm text-red-500">{formik?.errors?.plant_code}</p>
            )}
          </label>

          <label className="block mb-4">
            <span className="text-gray-700 font-medium">Address <span className="font-light">(optional)</span></span>
            <textarea
              placeholder="Address"
              value={formik.values.plant_address}
              readOnly={isView}
              className={`mt-2 w-full px-4 py-3 border rounded-lg 
                 border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400
                `}
              onChange={formik.handleChange}
              name="plant_address"
            />
            {formik?.touched.plant_address && formik?.errors?.plant_address && (
              <p className="text-sm text-red-500">{formik?.errors?.plant_address}</p>
            )}
          </label>

          <label className="block mb-4">
            <span className="text-gray-700 font-medium">Company <span className="text-red-500">*</span></span>
            <SearchableDropdown
              placeholder="Search Company"
              options={AllCompanyData?.data || []}
              value={formik.values.company_id}
              onChange={(val) => formik.setFieldValue("company_id", val)}
              error={formik.touched.company_id && formik.errors.company_id}
              disabled={isView}
              getOptionLabel={(c) => c.company_name}
              getOptionValue={(c) => c._id}
            />
          </label>
          <label className="block mb-6">
            <span className="text-gray-700 font-medium">GST <span className="font-light">(optional)</span></span>
            <input

              placeholder="gst"
               value={formik.values.gst}
              name="gst"
              readOnly={isView}
              className={`mt-2 w-full px-4 py-3 border rounded-lg 
                 border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400
                `}
              onChange={formik.handleChange}
            />
            {formik?.touched.gst && formik?.errors?.gst && (
              <p>{formik?.errors?.gst}</p>
            )}
          </label>

          <label className="block mb-6">
            <span className="text-gray-700 font-medium">Description <span className="font-light">(optional)</span></span>
            <textarea
            
              placeholder="description"
              value={formik.values.description}
              name="description"
              readOnly={isView}
             className={`mt-2 w-full px-4 py-3 border rounded-lg 
                 border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-400
                `}
              onChange={formik.handleChange}
            />
            {formik?.touched.description && formik?.errors?.description && (
              <p>{formik?.errors?.description}</p>
            )}
          </label>

          {/* Shifts — custom shift definitions (name + start/end times) */}
          <div className="block mb-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={runsShifts}
                disabled={isView}
                onChange={(e) => toggleShifts(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-400"
              />
              <span className="text-sm font-medium text-gray-700">This plant runs shifts</span>
            </label>

            {runsShifts && (
              <div className="mt-3 rounded-lg border border-gray-200 p-3">
                <div className="mb-1 grid grid-cols-[1fr_1fr_1fr_auto] gap-2 px-1 text-[11px] font-medium text-gray-500">
                  <span>Name</span>
                  <span>Starts</span>
                  <span>Ends</span>
                  <span></span>
                </div>
                {shifts.map((s, i) => (
                  <div key={i} className="mb-2 grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-2">
                    <input
                      type="text"
                      value={s.name || ""}
                      disabled={isView}
                      placeholder="Name"
                      maxLength={40}
                      onChange={(e) => updateShift(i, "name", e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <input
                      type="time"
                      value={s.start || ""}
                      disabled={isView}
                      onChange={(e) => updateShift(i, "start", e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <input
                      type="time"
                      value={s.end || ""}
                      disabled={isView}
                      onChange={(e) => updateShift(i, "end", e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <button
                      type="button"
                      disabled={isView}
                      onClick={() => removeShift(i)}
                      title="Remove shift"
                      className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-40"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
                {!isView && (
                  <button
                    type="button"
                    onClick={addShift}
                    className="mt-1 rounded-lg border border-dashed border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:border-blue-400 hover:text-blue-600"
                  >
                    + Add shift
                  </button>
                )}
                <p className="mt-2 text-xs text-gray-400">
                  Overnight shifts (e.g. 23:00 → 07:00) are supported. Employees of this plant can then be assigned a shift.
                </p>
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 transition font-medium"
          >
            {title[mode]}
          </button>
       </form>

        </div>

      </div>
    </div>
  );
}

export default AddPlantModal;