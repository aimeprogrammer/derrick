export const countries = [
  // 🇷🇼 EAST AFRICA
  {
    nationality: "Rwandan",
    country: "Rwanda",
    code: "+250",
    placeholder: "788123456",
    minLength: 9,
    maxLength: 9,
    groupPattern: [3, 3, 3],
  },
  {
    nationality: "Kenyan",
    country: "Kenya",
    code: "+254",
    placeholder: "712345678",
    minLength: 9,
    maxLength: 9,
    groupPattern: [3, 3, 3],
  },
  {
    nationality: "Ugandan",
    country: "Uganda",
    code: "+256",
    placeholder: "712345678",
    minLength: 9,
    maxLength: 9,
    groupPattern: [3, 3, 3],
  },
  {
    nationality: "Tanzanian",
    country: "Tanzania",
    code: "+255",
    placeholder: "712345678",
    minLength: 9,
    maxLength: 9,
    groupPattern: [3, 3, 3],
  },
  {
    nationality: "Burundian",
    country: "Burundi",
    code: "+257",
    placeholder: "79912345",
    minLength: 8,
    maxLength: 8,
    groupPattern: [2, 3, 3],
  },

  // 🇳🇬 WEST AFRICA
  {
    nationality: "Nigerian",
    country: "Nigeria",
    code: "+234",
    placeholder: "8123456789",
    minLength: 10,
    maxLength: 10,
    groupPattern: [3, 3, 4],
  },
  {
    nationality: "Ghanaian",
    country: "Ghana",
    code: "+233",
    placeholder: "241234567",
    minLength: 9,
    maxLength: 9,
    groupPattern: [3, 3, 3],
  },
  {
    nationality: "Ivorian",
    country: "Ivory Coast",
    code: "+225",
    placeholder: "0123456789",
    minLength: 10,
    maxLength: 10,
    groupPattern: [2, 2, 3, 3],
  },

  // 🇿🇦 SOUTHERN AFRICA
  {
    nationality: "South African",
    country: "South Africa",
    code: "+27",
    placeholder: "712345678",
    minLength: 9,
    maxLength: 9,
    groupPattern: [3, 3, 3],
  },
  {
    nationality: "Zimbabwean",
    country: "Zimbabwe",
    code: "+263",
    placeholder: "712345678",
    minLength: 9,
    maxLength: 9,
    groupPattern: [3, 3, 3],
  },

  // 🇳🇬 ORIGINAL + GLOBAL
  {
    nationality: "Sri Lankan",
    country: "Sri Lanka",
    code: "+94",
    placeholder: "715648460",
    minLength: 9,
    maxLength: 9,
    groupPattern: [2, 2, 2, 3],
  },
  {
    nationality: "Indian",
    country: "India",
    code: "+91",
    placeholder: "9876543210",
    minLength: 10,
    maxLength: 10,
    groupPattern: [5, 5],
  },
  {
    nationality: "British",
    country: "United Kingdom",
    code: "+44",
    placeholder: "7123456789",
    minLength: 10,
    maxLength: 10,
    groupPattern: [4, 3, 3],
  },
  {
    nationality: "American",
    country: "United States",
    code: "+1",
    placeholder: "2025550188",
    minLength: 10,
    maxLength: 10,
    groupPattern: [3, 3, 4],
  },

  // 🌍 FALLBACK
  {
    nationality: "Other",
    country: "Other",
    code: "+",
    placeholder: "Enter full number",
    minLength: 6,
    maxLength: 15,
    groupPattern: [3, 3, 3, 3, 3],
  },
];

export const getDefaultCountry = () => countries[0];

export const getCountryByNationality = (nationality) => {
  return countries.find((item) => item.nationality === nationality) || countries[0];
};

export const getCountryByCountryName = (countryName) => {
  return countries.find((item) => item.country === countryName) || countries[0];
};

export const onlyDigits = (value) => {
  return String(value || "").replace(/\D/g, "");
};

export const groupPhoneDigits = (digits, groupPattern) => {
  const cleanDigits = onlyDigits(digits);

  if (!cleanDigits) return "";

  const groups = [];
  let start = 0;

  for (const size of groupPattern) {
    if (start >= cleanDigits.length) break;

    groups.push(cleanDigits.slice(start, start + size));
    start += size;
  }

  if (start < cleanDigits.length) {
    groups.push(cleanDigits.slice(start));
  }

  return groups.filter(Boolean).join(" ");
};

export const formatCountryPhone = (countryData, localNumber) => {
  const digits = onlyDigits(localNumber);

  if (!digits) {
    return `${countryData.code} ${groupPhoneDigits(
      countryData.placeholder,
      countryData.groupPattern
    )}`;
  }

  if (countryData.code === "+") {
    return digits;
  }

  return `${countryData.code} ${groupPhoneDigits(
    digits,
    countryData.groupPattern
  )}`.trim();
};

export const validateCountryPhone = (countryData, localNumber) => {
  const digits = onlyDigits(localNumber);

  if (!digits) {
    return {
      valid: false,
      message: "WhatsApp / phone number is required",
    };
  }

  if (
    digits.length < countryData.minLength ||
    digits.length > countryData.maxLength
  ) {
    return {
      valid: false,
      message: `${countryData.country} phone number must be ${
        countryData.minLength
      }${
        countryData.minLength !== countryData.maxLength
          ? `-${countryData.maxLength}`
          : ""
      } digits after ${countryData.code}. Example: ${formatCountryPhone(
        countryData,
        countryData.placeholder
      )}`,
    };
  }

  return {
    valid: true,
    message: "",
  };
};