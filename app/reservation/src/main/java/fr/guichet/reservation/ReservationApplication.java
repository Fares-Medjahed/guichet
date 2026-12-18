package fr.guichet.reservation;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class ReservationApplication {
    public static void main(String[] args) {
        SpringApplication.run(ReservationApplication.class, args);
    }

    @Bean NewTopic created() { return TopicBuilder.name("reservation.created").partitions(1).replicas(1).build(); }
    @Bean NewTopic succeeded() { return TopicBuilder.name("payment.succeeded").partitions(1).replicas(1).build(); }
    @Bean NewTopic failed() { return TopicBuilder.name("payment.failed").partitions(1).replicas(1).build(); }
}
