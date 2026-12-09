import { useEffect, useState } from "react";
import { CloudSun, MapPin } from "lucide-react";

interface WeatherData {
  city: string;
  weather: string;
  temperature: string;
  wind: string;
  humidity: string;
  air_quality?: string;
}

export function WeatherWidget() {
  const [weather, setWeather] = useState<WeatherData | null>(null);

  useEffect(() => {
    fetch("https://uapis.cn/api/v1/misc/weather")
      .then((res) => res.json())
      .then((data) => {
        if (data && !data.error && (data.city || data.weather)) {
          setWeather(data);
        }
      })
      .catch(() => {
        // silent fail
      });
  }, []);

  if (!weather) return null;

  return (
    <div className="hidden items-center gap-1.5 rounded-full bg-default-100/60 px-2.5 py-1 text-[11px] text-default-600 dark:bg-default-100/30 dark:text-default-400 lg:flex">
      <CloudSun className="h-3.5 w-3.5 flex-shrink-0" strokeWidth={1.8} />
      <span className="flex items-center gap-1">
        {weather.city && (
          <>
            <MapPin className="h-2.5 w-2.5" strokeWidth={2} />
            <span>{weather.city}</span>
            <span className="text-default-300 dark:text-default-500">|</span>
          </>
        )}
        <span>{weather.weather}</span>
        {weather.temperature && <span>{weather.temperature}</span>}
      </span>
    </div>
  );
}
