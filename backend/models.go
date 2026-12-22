package main

import "time"

type ServiceStatus string

const (
	StatusHealthy  ServiceStatus = "healthy"
	StatusDegraded ServiceStatus = "degraded"
	StatusDown     ServiceStatus = "down"
)

type Service struct {
	ID       string        `json:"id"`
	Name     string        `json:"name"`
	Endpoint string        `json:"endpoint"`
	Status   ServiceStatus `json:"status"`
	Region   string        `json:"region"`
	Tags     []string      `json:"tags"`
	Version  string        `json:"version"`
}

type Metric struct {
	ServiceID string    `json:"service_id"`
	Timestamp time.Time `json:"timestamp"`
	CPU       float64   `json:"cpu"`
	RAM       float64   `json:"ram"`
	ReqRate   float64   `json:"req_rate"`
	ErrorRate float64   `json:"error_rate"`
}

type AlertSeverity string

const (
	SevCritical AlertSeverity = "critical"
	SevWarning  AlertSeverity = "warning"
	SevInfo      AlertSeverity = "info"
)

type Alert struct {
	ID        string        `json:"id"`
	ServiceID string        `json:"service_id"`
	Severity  AlertSeverity `json:"severity"`
	Message   string        `json:"message"`
	Triggered time.Time     `json:"triggered"`
	Ack       bool          `json:"ack"`
}

type User struct {
	ID           string `json:"id"`
	Username     string `json:"username"`
	PasswordHash string `json:"-"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}
