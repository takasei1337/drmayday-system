import { useRef, useState } from "react";

// For screens with mutually exclusive create/edit dialogs.
export function useFormSubmit() {
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  function submit(handler) {
    return async event => {
      event.preventDefault();
      if (inFlight.current) return;
      inFlight.current = true;
      setSaving(true);
      try {
        await handler(event);
      } finally {
        inFlight.current = false;
        setSaving(false);
      }
    };
  }
  return { saving, submit };
}
