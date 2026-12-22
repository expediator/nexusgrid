package main

import (
	"fmt"
	"math"
	"math/rand"
	"os"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
)

var (
	mu       sync.RWMutex
	services = map[string]*Service{}
	metrics  = map[string][]Metric{}
	alerts   = map[string]*Alert{}
	users    = map[string]*User{}
)

var jwtSecret = []byte(getEnv("JWT_SECRET", "nexusgrid-dev-secret"))

func getEnv(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func seedData() {
	svcs := []Service{
		{ID: "svc-1", Name: "auth-service", Endpoint: "https://auth.internal:8080", Status: StatusHealthy, Region: "us-east-1", Tags: []string{"auth", "core"}, Version: "2.3.1"},
		{ID: "svc-2", Name: "api-gateway", Endpoint: "https://gateway.internal:443", Status: StatusHealthy, Region: "us-east-1", Tags: []string{"gateway", "core"}, Version: "1.8.5"},
		{ID: "svc-3", Name: "notification-svc", Endpoint: "https://notify.internal:9000", Status: StatusDegraded, Region: "eu-west-1", Tags: []string{"notifications"}, Version: "0.9.2"},
		{ID: "svc-4", Name: "payment-service", Endpoint: "https://payments.internal:8443", Status: StatusHealthy, Region: "us-west-2", Tags: []string{"payments", "core"}, Version: "3.1.0"},
		{ID: "svc-5", Name: "analytics-engine", Endpoint: "https://analytics.internal:5000", Status: StatusDown, Region: "ap-south-1", Tags: []string{"analytics", "batch"}, Version: "1.2.0"},
	}
	for i := range svcs {
		s := svcs[i]
		services[s.ID] = &s

		// Generate 288 metric points (24h at 5-min intervals)
		now := time.Now()
		pts := make([]Metric, 288)
		baseCPU := 20.0 + rand.Float64()*40
		baseRAM := 30.0 + rand.Float64()*30
		baseRPS := 50.0 + rand.Float64()*200
		for j := 0; j < 288; j++ {
			t := now.Add(-time.Duration(287-j) * 5 * time.Minute)
			wave := math.Sin(float64(j) * math.Pi / 48)
			pts[j] = Metric{
				ServiceID: s.ID,
				Timestamp: t,
				CPU:       math.Min(100, baseCPU+wave*15+rand.Float64()*5),
				RAM:       math.Min(100, baseRAM+wave*8+rand.Float64()*3),
				ReqRate:   math.Max(0, baseRPS+wave*50+rand.Float64()*20),
				ErrorRate: rand.Float64() * 2,
			}
		}
		metrics[s.ID] = pts
	}

	alertList := []Alert{
		{ID: "alt-1", ServiceID: "svc-5", Severity: SevCritical, Message: "analytics-engine is unreachable (3 consecutive health check failures)", Triggered: time.Now().Add(-45 * time.Minute)},
		{ID: "alt-2", ServiceID: "svc-3", Severity: SevWarning, Message: "notification-svc p99 latency exceeded 2000ms threshold", Triggered: time.Now().Add(-12 * time.Minute)},
		{ID: "alt-3", ServiceID: "svc-2", Severity: SevInfo, Message: "api-gateway traffic spike: 3.2× above hourly baseline", Triggered: time.Now().Add(-3 * time.Minute)},
	}
	for i := range alertList {
		a := alertList[i]
		alerts[a.ID] = &a
	}

	hash, _ := bcrypt.GenerateFromPassword([]byte("admin"), bcrypt.DefaultCost)
	users["admin"] = &User{ID: "usr-1", Username: "admin", PasswordHash: string(hash)}
}

func jwtMiddleware(c *fiber.Ctx) error {
	auth := c.Get("Authorization")
	if len(auth) < 8 || auth[:7] != "Bearer " {
		return c.Status(401).JSON(fiber.Map{"error": "missing token"})
	}
	tok, err := jwt.Parse(auth[7:], func(t *jwt.Token) (interface{}, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method")
		}
		return jwtSecret, nil
	})
	if err != nil || !tok.Valid {
		return c.Status(401).JSON(fiber.Map{"error": "invalid token"})
	}
	return c.Next()
}

func main() {
	seedData()

	app := fiber.New()
	app.Use(logger.New())
	app.Use(cors.New())

	// Auth
	app.Post("/api/auth/login", func(c *fiber.Ctx) error {
		var req LoginRequest
		if err := c.BodyParser(&req); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
		}
		mu.RLock()
		user, ok := users[req.Username]
		mu.RUnlock()
		if !ok || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)) != nil {
			return c.Status(401).JSON(fiber.Map{"error": "invalid credentials"})
		}
		tok := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
			"sub": user.ID,
			"usr": user.Username,
			"exp": time.Now().Add(24 * time.Hour).Unix(),
		})
		signed, _ := tok.SignedString(jwtSecret)
		return c.JSON(LoginResponse{Token: signed, User: *user})
	})

	api := app.Group("/api", jwtMiddleware)

	// Services
	api.Get("/services", func(c *fiber.Ctx) error {
		mu.RLock()
		defer mu.RUnlock()
		list := make([]*Service, 0, len(services))
		for _, s := range services {
			list = append(list, s)
		}
		return c.JSON(list)
	})

	api.Post("/services", func(c *fiber.Ctx) error {
		var s Service
		if err := c.BodyParser(&s); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
		}
		s.ID = fmt.Sprintf("svc-%d", time.Now().UnixMilli())
		mu.Lock()
		services[s.ID] = &s
		mu.Unlock()
		return c.Status(201).JSON(s)
	})

	api.Put("/services/:id", func(c *fiber.Ctx) error {
		id := c.Params("id")
		var updates Service
		if err := c.BodyParser(&updates); err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "invalid body"})
		}
		mu.Lock()
		defer mu.Unlock()
		svc, ok := services[id]
		if !ok {
			return c.Status(404).JSON(fiber.Map{"error": "service not found"})
		}
		if updates.Status != "" {
			svc.Status = updates.Status
		}
		if updates.Version != "" {
			svc.Version = updates.Version
		}
		return c.JSON(svc)
	})

	api.Get("/services/:id/metrics", func(c *fiber.Ctx) error {
		id := c.Params("id")
		mu.RLock()
		defer mu.RUnlock()
		pts, ok := metrics[id]
		if !ok {
			return c.Status(404).JSON(fiber.Map{"error": "service not found"})
		}
		// Return last 288 points (24h)
		if len(pts) > 288 {
			pts = pts[len(pts)-288:]
		}
		return c.JSON(pts)
	})

	// Alerts
	api.Get("/alerts", func(c *fiber.Ctx) error {
		mu.RLock()
		defer mu.RUnlock()
		list := make([]*Alert, 0, len(alerts))
		for _, a := range alerts {
			list = append(list, a)
		}
		return c.JSON(list)
	})

	api.Post("/alerts/:id/ack", func(c *fiber.Ctx) error {
		id := c.Params("id")
		mu.Lock()
		defer mu.Unlock()
		a, ok := alerts[id]
		if !ok {
			return c.Status(404).JSON(fiber.Map{"error": "alert not found"})
		}
		a.Ack = true
		return c.JSON(a)
	})

	port := getEnv("PORT", "3001")
	app.Listen(":" + port)
}
